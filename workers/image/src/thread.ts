import { runThread } from "@filemora/server"
import { processImage } from "./process"

runThread(processImage)
