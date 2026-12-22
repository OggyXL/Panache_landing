import { runThread } from "@filemora/server"
import { processPdf } from "./process"

runThread(processPdf)
