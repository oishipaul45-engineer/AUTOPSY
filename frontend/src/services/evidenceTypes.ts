export type EvidenceData = Record<string, unknown>;

export interface EvidenceRecord {
  id: string;
  filename: string;
  type: string;
  importedAt: string;
  fingerprint: string;
  data: EvidenceData;
}
