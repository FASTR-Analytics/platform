import { z } from "zod";

export const datasetTypeSchema = z.enum(["hmis", "hfa", "iceh"]);
export type DatasetType = z.infer<typeof datasetTypeSchema>;

// Every cell is text, so the function that builds a table states how it
// writes a missing value.
export type CsvTable = { colHeaders: string[]; aoa: string[][] };
