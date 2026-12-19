import { Request, Response, NextFunction } from 'express';
import { z, ZodSchema } from 'zod';

/**
 * Validates and strips unknown keys from req.body (mass-assignment protection).
 */
export function validateBody<T extends ZodSchema>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Malformed or invalid request payload.',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.') || 'body',
          message: i.message,
        })),
      });
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function validateParams<T extends ZodSchema>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        code: 'INVALID_PARAMETERS',
        message: 'Invalid URL route parameter.',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
      return;
    }
    next();
  };
}

export function validateQuery<T extends ZodSchema>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        code: 'INVALID_QUERY',
        message: 'Invalid query parameters.',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      });
      return;
    }
    next();
  };
}

export const safeIdParamSchema = z.object({
  id: z.string().trim().min(1, 'ID is required').max(128).regex(/^[A-Za-z0-9_.:-]+$/, 'Invalid ID format'),
});

export const fhirRetrieveParamsSchema = z.object({
  resourceType: z.enum(['Patient', 'Bundle', 'Observation', 'DiagnosticReport', 'MedicationRequest', 'Encounter', 'Practitioner', 'Organization', 'Consent', 'Provenance']),
  externalId: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_.-]+$/),
});

export const consentRequestSchema = z.object({
  patientId: z.string().trim().min(1, 'Patient identifier is required').max(128),
  categories: z.array(z.string().trim().min(1).max(60)).min(1).max(12).optional(),
  scope: z.string().trim().min(1).max(240).optional(),
  purpose: z.string().trim().min(3, 'Clinical purpose is required').max(300),
  durationDays: z.number().int().min(1).max(365).optional(),
});

export const consentGrantSchema = z.object({
  doctorUserId: z.string().trim().min(1, 'Doctor user ID is required').max(128),
  scope: z.string().trim().min(1).max(240).optional(),
  categories: z.array(z.string().trim().min(1).max(60)).min(1).max(12).optional(),
  purpose: z.string().trim().max(300).optional(),
  durationDays: z.number().int().min(1).max(365).optional(),
});

export const consentRespondSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  categories: z.array(z.string().trim().min(1).max(60)).min(1).max(12).optional(),
  scope: z.string().trim().min(1).max(240).optional(),
  durationDays: z.number().int().min(1).max(365).optional(),
});

export const fhirImportSchema = z.object({
  patientId: z.string().trim().max(128).optional(),
  fhirBundle: z.object({
    resourceType: z.literal('Bundle'),
    id: z.string().trim().max(160).optional(),
    type: z.string().trim().max(40).optional(),
    entry: z
      .array(
        z.object({
          fullUrl: z.string().max(400).optional(),
          resource: z
            .object({
              resourceType: z.string().trim().min(1).max(64),
              id: z.string().trim().max(160).optional(),
            })
            .passthrough(),
        })
      )
      .min(1, 'FHIR Bundle entry array must contain at least one resource')
      .max(250, 'FHIR Bundle exceeds 250-entry safety cap'),
  }).passthrough(),
});
