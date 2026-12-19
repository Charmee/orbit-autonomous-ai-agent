export type StepStatus = "running" | "completed" | "failed" | "approval_required";
export type Activity = { id:string; kind:"plan"|"tool"|"result"|"error"|"approval"; title:string; detail?:string; status?:StepStatus; timestamp:string };
export type ChatMessage = { role:"user"|"assistant"; content:string; activities?:Activity[] };
export type AgentResponse = { message:string; activities:Activity[]; needsApproval?:boolean };