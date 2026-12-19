import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type PDFDocumentType from 'pdfkit';
import QRCode from 'qrcode';
import { savePrivateMedicalFile, readPrivateMedicalFileBuffer } from './privateStorage.js';

async function loadPdfDocumentClass(): Promise<typeof PDFDocumentType> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('pdfkit');
    return mod?.default || mod;
  } catch {
    const mod: any = await import('pdfkit');
    return mod?.default || mod;
  }
}

const PUBLIC_APP_URL = (process.env.APP_BASE_URL || 'https://bharat-healthconnect.vercel.app').replace(/\/+$/, '');

export function buildVerificationUrl(verificationToken: string): string {
  return `${PUBLIC_APP_URL}/verify/${encodeURIComponent(verificationToken)}`;
}

export async function generateQrPngBuffer(payload: string): Promise<Buffer> {
  return QRCode.toBuffer(payload, {
    type: 'png',
    width: 140,
    margin: 1,
    errorCorrectionLevel: 'M',
  });
}

export function sha256Checksum(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export async function storeGeneratedPrivatePdf(params: {
  objectPath: string;
  localFileName: string;
  pdfBuffer: Buffer;
}): Promise<{ storageProvider: string; path: string; checksum: string }> {
  const checksum = sha256Checksum(params.pdfBuffer);
  const tmpDir = process.env.VERCEL === '1'
    ? path.join('/tmp', 'uploads', 'generated-pdfs')
    : path.resolve(process.cwd(), 'uploads', 'generated-pdfs');
  if (!fs.existsSync(tmpDir)) {
    fs.mkdirSync(tmpDir, { recursive: true });
  }
  const localPath = path.join(tmpDir, params.localFileName || path.basename(params.objectPath));
  fs.writeFileSync(localPath, params.pdfBuffer);

  const saved = await savePrivateMedicalFile({
    objectPath: params.objectPath,
    localFilePath: localPath,
    contentType: 'application/pdf',
  });

  if (saved.storageProvider === 'FIREBASE_CLOUD_STORAGE' && fs.existsSync(localPath) && tmpDir.startsWith(os.tmpdir())) {
    try { fs.unlinkSync(localPath); } catch { /* ignore */ }
  }

  return {
    storageProvider: saved.storageProvider,
    path: saved.key,
    checksum,
  };
}

export async function loadPrivatePdfBuffer(storedPath?: string | null): Promise<Buffer | null> {
  if (!storedPath) return null;
  if (storedPath.startsWith('/uploads/')) {
    const abs = path.resolve(process.cwd(), '.' + storedPath);
    return readPrivateMedicalFileBuffer(abs);
  }
  return readPrivateMedicalFileBuffer(storedPath);
}

export interface PrescriptionPdfPayload {
  prescriptionNumber: string;
  consultationNumber?: string;
  appointmentNumber?: string;
  patientCode?: string;
  patientName: string;
  patientAge?: string | number;
  patientGender?: string;
  patientAllergies?: string;
  patientPhone?: string;
  hospitalName: string;
  hospitalAddress: string;
  doctorName: string;
  doctorRegNo: string;
  doctorSpecialty: string;
  consultationDateTime: string;
  clinicalObservations?: string;
  diagnosis?: string;
  followUpDate?: string;
  instructions?: string;
  status: string;
  recordVersion?: number;
  verificationToken: string;
  items: Array<{
    medicineName: string;
    dosage: string;
    frequency: string;
    route?: string;
    duration: string;
    instructions?: string;
  }>;
}

export async function generatePrescriptionPdfBuffer(data: PrescriptionPdfPayload): Promise<Buffer> {
  const PDFDocument = await loadPdfDocumentClass();
  const verifyUrl = buildVerificationUrl(data.verificationToken);
  const qrPng = await generateQrPngBuffer(verifyUrl);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header Band
    doc.rect(0, 0, doc.page.width, 76).fill('#0F766E');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(18).text('BHARAT HEALTHCONNECT', 42, 20);
    doc.font('Helvetica').fontSize(9.5).text('One Nation. One Connected Healthcare Ecosystem — Digital Clinical Prescription', 42, 43);
    doc.font('Helvetica-Bold').fontSize(10).text(data.prescriptionNumber, 360, 24, { align: 'right', width: 192 });
    doc.font('Helvetica').fontSize(8.5).text(`Status: ${data.status}  |  Version: v${data.recordVersion || 1}`, 360, 41, { align: 'right', width: 192 });

    // Hospital & Doctor Block
    let y = 92;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11).text(data.hospitalName || 'Bharat HealthConnect Network Hospital', 42, y);
    doc.font('Helvetica').fontSize(9).fillColor('#475569').text(data.hospitalAddress || 'India National Healthcare Network', 42, y + 15, { width: 320 });

    // QR Code top-right
    doc.image(qrPng, 462, y - 4, { width: 88, height: 88 });
    doc.font('Helvetica').fontSize(7.5).fillColor('#475569').text('Scan to Verify Rx', 462, y + 86, { width: 88, align: 'center' });

    y += 42;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10).text(`Dr. ${data.doctorName.replace(/^Dr\.\s*/i, '')}`, 42, y);
    doc.font('Helvetica').fontSize(9).fillColor('#334155').text(
      `${data.doctorSpecialty || 'General Medicine'}  |  Reg. No: ${data.doctorRegNo || 'NMC-VERIFIED'}`,
      42,
      y + 14
    );
    doc.text(`Issued Date/Time: ${data.consultationDateTime}`, 42, y + 27);

    // Reference Identifiers Box
    y += 52;
    doc.roundedRect(42, y, 511, 44, 6).fillAndStroke('#F8FAFC', '#CBD5E1');
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5);
    doc.text(`Prescription ID: ${data.prescriptionNumber}`, 52, y + 9);
    doc.text(`Consultation ID: ${data.consultationNumber || 'N/A'}`, 235, y + 9);
    doc.text(`Appointment ID: ${data.appointmentNumber || 'N/A'}`, 405, y + 9);
    doc.text(`Patient ID: ${data.patientCode || 'N/A'}`, 52, y + 25);
    doc.text(`Patient: ${data.patientName}`, 235, y + 25);
    doc.text(`Age/Sex: ${data.patientAge || 'N/A'} / ${data.patientGender || 'N/A'}`, 405, y + 25);

    y += 56;
    if (data.patientAllergies) {
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#B45309').text(`Recorded Allergies: ${data.patientAllergies}`, 42, y);
      y += 16;
    }

    // Diagnosis & Clinical Observations
    if (data.diagnosis) {
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0F172A').text('Diagnosis:', 42, y);
      doc.font('Helvetica').fontSize(9).fillColor('#334155').text(data.diagnosis, 108, y, { width: 445 });
      y = doc.y + 8;
    }
    if (data.clinicalObservations) {
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0F172A').text('Clinical Observations:', 42, y);
      doc.font('Helvetica').fontSize(9).fillColor('#334155').text(data.clinicalObservations, 42, y + 13, { width: 511 });
      y = doc.y + 10;
    }

    // Medications Table Header
    const drawMedHeader = (topY: number) => {
      doc.rect(42, topY, 511, 22).fill('#0F172A');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5);
      doc.text('#', 48, topY + 7);
      doc.text('Medicine Name', 68, topY + 7);
      doc.text('Dosage', 225, topY + 7);
      doc.text('Frequency', 290, topY + 7);
      doc.text('Route', 375, topY + 7);
      doc.text('Duration', 425, topY + 7);
      doc.text('Instructions', 475, topY + 7);
      return topY + 26;
    };

    y = drawMedHeader(y + 4);
    data.items.forEach((item, idx) => {
      if (y > 720) {
        doc.addPage();
        y = drawMedHeader(48);
      }
      if (idx % 2 === 1) {
        doc.rect(42, y - 3, 511, 24).fill('#F8FAFC');
      }
      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5).text(String(idx + 1), 48, y);
      doc.text(item.medicineName || '', 68, y, { width: 152 });
      doc.font('Helvetica').fillColor('#334155');
      doc.text(item.dosage || '-', 225, y, { width: 60 });
      doc.text(item.frequency || '-', 290, y, { width: 80 });
      doc.text(item.route || 'Oral', 375, y, { width: 46 });
      doc.text(item.duration || '-', 425, y, { width: 46 });
      doc.text(item.instructions || '-', 475, y, { width: 76 });
      y = Math.max(y + 24, doc.y + 6);
    });

    y += 14;
    if (y > 700) {
      doc.addPage();
      y = 50;
    }

    if (data.instructions || data.followUpDate) {
      doc.roundedRect(42, y, 511, 44, 6).fillAndStroke('#F0FDFA', '#99F6E4');
      doc.fillColor('#115E59').font('Helvetica-Bold').fontSize(8.5).text('General Instructions & Follow-Up', 52, y + 8);
      doc.font('Helvetica').fontSize(8.5).fillColor('#0F172A').text(
        `${data.instructions || 'Take medicines strictly as prescribed.'}${data.followUpDate ? `  |  Follow-up Date: ${data.followUpDate}` : ''}`,
        52,
        y + 22,
        { width: 490 }
      );
      y += 58;
    }

    // Verified Clinician Issuance Box (Never simulates cryptographic PKI signature)
    doc.roundedRect(42, y, 511, 48, 6).stroke('#CBD5E1');
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5).text(
      `Verified Clinician Issuance: Dr. ${data.doctorName.replace(/^Dr\.\s*/i, '')} (${data.doctorRegNo || 'NMC-VERIFIED'})`,
      52,
      y + 10
    );
    doc.font('Helvetica').fontSize(8).fillColor('#475569').text(
      `Issued electronically via authenticated Bharat HealthConnect physician session (${data.consultationDateTime}). Verification Token: ${data.verificationToken}`,
      52,
      y + 25,
      { width: 490 }
    );

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748B').text(
        `Bharat HealthConnect • Official Rx ${data.prescriptionNumber} • Page ${i + 1} of ${range.count}`,
        42,
        doc.page.height - 28,
        { align: 'center', width: 511 }
      );
    }

    doc.end();
  });
}

export interface DiagnosticReportPdfPayload {
  reportNumber: string;
  labRequestNumber?: string;
  sampleNumber?: string;
  patientCode?: string;
  patientName: string;
  patientAge?: string | number;
  patientGender?: string;
  hospitalName?: string;
  consultationNumber?: string;
  doctorName?: string;
  laboratoryName: string;
  laboratoryAddress: string;
  testName: string;
  sampleType: string;
  collectionDateTime: string;
  reportGenerationDate: string;
  clinicalObservations?: string;
  technicianName?: string;
  pathologistName: string;
  status: string;
  recordVersion: number;
  verificationToken: string;
  results: Array<{
    parameterName: string;
    observedValue: string;
    unit: string;
    referenceRange: string;
    flag: string;
  }>;
}

export async function generateDiagnosticReportPdfBuffer(data: DiagnosticReportPdfPayload): Promise<Buffer> {
  const PDFDocument = await loadPdfDocumentClass();
  const verifyUrl = buildVerificationUrl(data.verificationToken);
  const qrPng = await generateQrPngBuffer(verifyUrl);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 42, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header
    doc.rect(0, 0, doc.page.width, 76).fill('#1E293B');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(17).text('BHARAT HEALTHCONNECT', 42, 20);
    doc.font('Helvetica').fontSize(9.5).text('Diagnostic Pathology & Laboratory Investigation Report', 42, 43);
    doc.font('Helvetica-Bold').fontSize(10).text(data.reportNumber, 360, 24, { align: 'right', width: 192 });
    doc.font('Helvetica').fontSize(8.5).text(`Version v${data.recordVersion}  |  Status: ${data.status}`, 360, 41, { align: 'right', width: 192 });

    let y = 92;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11).text(data.laboratoryName, 42, y);
    doc.font('Helvetica').fontSize(9).fillColor('#475569').text(data.laboratoryAddress || 'NABL Accredited Network Laboratory', 42, y + 15, { width: 350 });

    doc.image(qrPng, 462, y - 4, { width: 88, height: 88 });
    doc.font('Helvetica').fontSize(7.5).fillColor('#475569').text('Verify Report QR', 462, y + 86, { width: 88, align: 'center' });

    y += 42;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(10).text(`Investigation: ${data.testName}`, 42, y, { width: 400 });
    doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(
      `Sample Type: ${data.sampleType || 'Venous Blood'}  |  Collected: ${data.collectionDateTime}`,
      42,
      y + 16
    );
    doc.text(`Report Generated: ${data.reportGenerationDate}`, 42, y + 29);

    y += 52;
    doc.roundedRect(42, y, 511, 56, 6).fillAndStroke('#F8FAFC', '#CBD5E1');
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5);
    doc.text(`Report ID: ${data.reportNumber}`, 52, y + 9);
    doc.text(`Lab Request ID: ${data.labRequestNumber || 'N/A'}`, 235, y + 9);
    doc.text(`Sample ID: ${data.sampleNumber || 'N/A'}`, 405, y + 9);
    doc.text(`Patient ID: ${data.patientCode || 'N/A'}`, 52, y + 25);
    doc.text(`Patient: ${data.patientName} (${data.patientAge || 'N/A'}/${data.patientGender || 'N/A'})`, 235, y + 25);
    doc.text(`Referring Dr: ${data.doctorName || 'Self / OPD'}`, 52, y + 40);
    doc.text(`Hospital: ${data.hospitalName || 'Network Facility'}`, 235, y + 40);
    doc.text(`Consult ID: ${data.consultationNumber || 'N/A'}`, 405, y + 40);

    y += 70;
    const drawResultHeader = (topY: number) => {
      doc.rect(42, topY, 511, 22).fill('#0F766E');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5);
      doc.text('Test Parameter', 48, topY + 7);
      doc.text('Measured Value', 220, topY + 7);
      doc.text('Unit', 310, topY + 7);
      doc.text('Lab Reference Range', 375, topY + 7);
      doc.text('Flag', 502, topY + 7);
      return topY + 26;
    };

    y = drawResultHeader(y);
    if (data.results.length === 0) {
      doc.fillColor('#475569').font('Helvetica').fontSize(9).text('Qualitative / uploaded pathology findings attached below.', 48, y + 4);
      y += 24;
    } else {
      data.results.forEach((r, idx) => {
        if (y > 725) {
          doc.addPage();
          y = drawResultHeader(48);
        }
        if (idx % 2 === 1) {
          doc.rect(42, y - 3, 511, 22).fill('#F8FAFC');
        }
        const flagColor =
          r.flag === 'CRITICAL'
            ? '#DC2626'
            : r.flag === 'HIGH' || r.flag === 'LOW'
              ? '#D97706'
              : '#047857';
        doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5).text(r.parameterName, 48, y, { width: 165 });
        doc.font('Helvetica').text(String(r.observedValue), 220, y, { width: 82 });
        doc.text(r.unit || '-', 310, y, { width: 60 });
        doc.text(r.referenceRange || '-', 375, y, { width: 120 });
        doc.font('Helvetica-Bold').fillColor(flagColor).text(r.flag || 'NORMAL', 502, y, { width: 48 });
        y = Math.max(y + 22, doc.y + 5);
      });
    }

    y += 12;
    if (y > 685) {
      doc.addPage();
      y = 50;
    }

    if (data.clinicalObservations) {
      doc.roundedRect(42, y, 511, 46, 6).fillAndStroke('#F8FAFC', '#E2E8F0');
      doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5).text('Clinical Observations & Pathologist Interpretation', 52, y + 8);
      doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(data.clinicalObservations, 52, y + 22, { width: 490 });
      y += 58;
    }

    doc.roundedRect(42, y, 511, 48, 6).stroke('#CBD5E1');
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5).text(
      `Processed By (Lab Technician): ${data.technicianName || 'Authorized Lab Technician'}   |   Verified By: ${data.pathologistName}`,
      52,
      y + 10,
      { width: 490 }
    );
    doc.font('Helvetica').fontSize(8).fillColor('#475569').text(
      `Authenticated Bharat HealthConnect Laboratory Record • Verification Token: ${data.verificationToken} • Version v${data.recordVersion}`,
      52,
      y + 27,
      { width: 490 }
    );

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.font('Helvetica').fontSize(7.5).fillColor('#64748B').text(
        `Bharat HealthConnect • Official Report ${data.reportNumber} • Page ${i + 1} of ${range.count}`,
        42,
        doc.page.height - 28,
        { align: 'center', width: 511 }
      );
    }

    doc.end();
  });
}
