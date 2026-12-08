import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../db.js';
import { AuthUser } from '../middleware/auth.js';
import { getAgentById } from './agentRegistry.js';
import { ToolExecutionContext } from './secureTools.js';

export interface AgentStepDefinition {
  agentId: string;
  stepName: string;
  capability?: string;
  run: (ctx: ToolExecutionContext) => Promise<{
    summary: string;
    dataSource: 'LIVE_PLATFORM_DATA' | 'GENERAL_CLINICAL_GUIDANCE' | 'EMERGENCY_PROTOCOL';
    structuredOutput: Record<string, any>;
    redFlagTriggered?: boolean;
    followUps?: string[];
    missingInfoQuestions?: string[];
    proposedApproval?: {
      actionType: string;
      title: string;
      summary: string;
      payload: Record<string, any>;
    };
  }>;
}

export interface WorkflowStepOutcome {
  agentId: string;
  agentCode: string;
  agentName: string;
  stepName: string;
  status: 'COMPLETED' | 'FAILED' | 'TIMED_OUT';
  durationMs: number;
  dataSource: 'LIVE_PLATFORM_DATA' | 'GENERAL_CLINICAL_GUIDANCE' | 'EMERGENCY_PROTOCOL';
  summary: string;
  structuredOutput: Record<string, any>;
  redFlagTriggered?: boolean;
  followUps?: string[];
  missingInfoQuestions?: string[];
  approvalId?: string;
}

async function runWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) => setTimeout(() => reject(new Error(`TIMEOUT:${label}`)), timeoutMs)),
  ]);
}

export async function executeAgentStep(
  workflowRunId: string,
  conversationId: string,
  user: AuthUser,
  stepOrder: number,
  def: AgentStepDefinition
): Promise<WorkflowStepOutcome> {
  const spec = getAgentById(def.agentId);
  const timeoutMs = spec?.timeoutMs || 6000;

  const task = await prisma.aIAgentTask.create({
    data: {
      workflowRunId,
      agentId: def.agentId,
      taskType: def.stepName,
      inputSummaryJson: JSON.stringify({ role: user.role, stepName: def.stepName }),
      status: 'RUNNING',
    },
  });

  const stepRow = await prisma.aIWorkflowStep.create({
    data: {
      workflowRunId,
      stepOrder,
      agentId: def.agentId,
      stepName: def.stepName,
      status: 'RUNNING',
    },
  });

  const startedAt = Date.now();
  let attempt = 0;
  let lastErr: any = null;

  while (attempt < 2) {
    attempt++;
    const execRow = await prisma.aIAgentExecution.create({
      data: {
        taskId: task.id,
        agentId: def.agentId,
        retryCount: attempt - 1,
        status: 'RUNNING',
      },
    });

    try {
      const result = await runWithTimeout(def.run({ user, executionId: execRow.id }), timeoutMs, def.agentId);
      const durationMs = Date.now() - startedAt;

      await Promise.all([
        prisma.aIAgentExecution.update({
          where: { id: execRow.id },
          data: { status: 'COMPLETED', durationMs },
        }),
        prisma.aIAgentTask.update({
          where: { id: task.id },
          data: { status: 'COMPLETED', outputSummaryJson: JSON.stringify({ dataSource: result.dataSource }) },
        }),
        prisma.aIWorkflowStep.update({
          where: { id: stepRow.id },
          data: { status: 'COMPLETED', outputJson: JSON.stringify({ summary: result.summary.slice(0, 240) }) },
        }),
        prisma.aIUsageRecord.create({
          data: {
            workflowRunId,
            userId: user.id,
            userRole: user.role,
            agentId: def.agentId,
            capability: def.capability || 'GENERAL_CONVERSATION',
            promptTokens: Math.max(40, Math.round(def.stepName.length * 4)),
            completionTokens: Math.max(60, Math.round(result.summary.length / 4)),
            latencyMs: durationMs,
            providerUsed: process.env.GEMINI_API_KEY ? 'GEMINI_API' : 'DETERMINISTIC_CLINICAL_ENGINE',
          },
        }),
      ]);

      let approvalId: string | undefined;
      if (result.proposedApproval) {
        const appr = await prisma.aIApproval.create({
          data: {
            workflowRunId,
            conversationId,
            userId: user.id,
            actionType: result.proposedApproval.actionType,
            title: result.proposedApproval.title,
            summary: result.proposedApproval.summary,
            payloadJson: JSON.stringify(result.proposedApproval.payload),
            status: 'PENDING',
          },
        });
        approvalId = appr.id;
      }

      return {
        agentId: def.agentId,
        agentCode: spec?.code || '?',
        agentName: spec?.name || def.agentId,
        stepName: def.stepName,
        status: 'COMPLETED',
        durationMs,
        dataSource: result.dataSource,
        summary: result.summary,
        structuredOutput: result.structuredOutput,
        redFlagTriggered: result.redFlagTriggered,
        followUps: result.followUps,
        missingInfoQuestions: result.missingInfoQuestions,
        approvalId,
      };
    } catch (err: any) {
      lastErr = err;
      const isTimeout = String(err?.message || '').startsWith('TIMEOUT:');
      const durationMs = Date.now() - startedAt;
      await prisma.aIAgentExecution.update({
        where: { id: execRow.id },
        data: { status: isTimeout ? 'TIMED_OUT' : 'FAILED', durationMs, errorMessage: String(err?.message || 'Error').slice(0, 200) },
      });
      if (isTimeout) break; // Do not retry on timeout
    }
  }

  const durationMs = Date.now() - startedAt;
  const timedOut = String(lastErr?.message || '').startsWith('TIMEOUT:');
  await Promise.all([
    prisma.aIAgentTask.update({ where: { id: task.id }, data: { status: timedOut ? 'TIMED_OUT' : 'FAILED' } }),
    prisma.aIWorkflowStep.update({ where: { id: stepRow.id }, data: { status: 'FAILED' } }),
  ]);

  return {
    agentId: def.agentId,
    agentCode: spec?.code || '?',
    agentName: spec?.name || def.agentId,
    stepName: def.stepName,
    status: timedOut ? 'TIMED_OUT' : 'FAILED',
    durationMs,
    dataSource: 'GENERAL_CLINICAL_GUIDANCE',
    summary: `${spec?.name || def.agentId} encountered an operational delay; core platform services remain unaffected.`,
    structuredOutput: { error: lastErr?.message || 'Execution error' },
  };
}

export async function runMultiAgentWorkflow(params: {
  conversationId: string;
  user: AuthUser;
  intent: string;
  executionMode: 'SEQUENTIAL' | 'PARALLEL' | 'CONDITIONAL';
  idempotencyKey?: string;
  steps: AgentStepDefinition[];
}): Promise<{ workflowRunId: string; outcomes: WorkflowStepOutcome[] }> {
  const idem = params.idempotencyKey || `wf_${uuidv4()}`;
  const workflowRun = await prisma.aIWorkflowRun.create({
    data: {
      conversationId: params.conversationId,
      userId: params.user.id,
      userRole: params.user.role,
      organizationId: params.user.organizationId || params.user.hospitalId || params.user.pharmacyId || params.user.laboratoryId || null,
      intent: params.intent,
      executionMode: params.executionMode,
      status: 'RUNNING',
      idempotencyKey: idem,
    },
  });

  let outcomes: WorkflowStepOutcome[] = [];

  if (params.executionMode === 'PARALLEL') {
    const settled = await Promise.allSettled(
      params.steps.map((st, idx) => executeAgentStep(workflowRun.id, params.conversationId, params.user, idx + 1, st))
    );
    outcomes = settled
      .filter((s): s is PromiseFulfilledResult<WorkflowStepOutcome> => s.status === 'fulfilled')
      .map((s) => s.value);
  } else {
    for (let i = 0; i < params.steps.length; i++) {
      const out = await executeAgentStep(workflowRun.id, params.conversationId, params.user, i + 1, params.steps[i]);
      outcomes.push(out);
      if (params.executionMode === 'CONDITIONAL' && out.redFlagTriggered) {
        break; // Short-circuit immediately on emergency triage red flag
      }
    }
  }

  const hasPendingApproval = outcomes.some((o) => Boolean(o.approvalId));
  await prisma.aIWorkflowRun.update({
    where: { id: workflowRun.id },
    data: {
      status: hasPendingApproval ? 'AWAITING_APPROVAL' : 'COMPLETED',
      completedAt: new Date(),
    },
  });

  return { workflowRunId: workflowRun.id, outcomes };
}
