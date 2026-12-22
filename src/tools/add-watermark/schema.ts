import { z } from "zod"

export const addWatermarkOptions = z.object({
  text: z.string().trim().min(1).max(80).default("CONFIDENTIAL"),
  fontSize: z.coerce.number().min(12).max(200).default(60),
  opacity: z.coerce.number().min(0.05).max(1).default(0.2),
  angle: z.enum(["diagonal", "horizontal"]).default("diagonal"),
  color: z.enum(["gray", "red", "blue"]).default("gray"),
})
export type AddWatermarkOptions = z.infer<typeof addWatermarkOptions>
