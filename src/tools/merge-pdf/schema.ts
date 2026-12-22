import { z } from "zod"

export const mergePdfOptions = z.object({})
export type MergePdfOptions = z.infer<typeof mergePdfOptions>
