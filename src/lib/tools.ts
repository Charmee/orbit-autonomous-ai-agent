import { sql } from "@vercel/postgres";
import { z } from "zod";
export type ToolResult={ok:boolean;output:unknown};
type ToolDef={description:string;parameters:Record<string,unknown>;execute:(args:unknown)=>Promise<ToolResult>};
const calc=z.object({expression:z.string().min(1).max(200)}), task=z.object({title:z.string().min(2).max(160),dueDate:z.string().optional(),notes:z.string().max(500).optional()}), search=z.object({query:z.string().min(2).max(300)}), data=z.object({values:z.array(z.number()).min(1).max(500),operation:z.enum(["sum","average","min","max","count"])});
function calculate(s:string):number{
  if(!/^[\d+\-*/().%\s]+$/.test(s)) throw Error("Only basic arithmetic is supported.");
  const tokens = s.match(/\d+(?:\.\d+)?|[()+*/%\-]/g) || [];
  const compact = s.replace(/\s/g, "");
  if(tokens.join("") !== compact) throw Error("Invalid expression.");
  const output:string[] = [], operators:string[] = [];
  const precedence:Record<string,number> = {"+":1,"-":1,"*":2,"/":2,"%":2,"u-":3,"u+":3};
  let previous = "";
  for (const raw of tokens) {
    let token = raw;
    if (/^\d/.test(token)) output.push(token);
    else if (token === "(") operators.push(token);
    else if (token === ")") {
      while (operators.length && operators.at(-1) !== "(") output.push(operators.pop()!);
      if (operators.pop() !== "(") throw Error("Mismatched parentheses.");
    } else {
      if ((token === "-" || token === "+") && (!previous || ["(","+","-","*","/","%"].includes(previous))) token = token === "-" ? "u-" : "u+";
      while (operators.length && operators.at(-1) !== "(" && precedence[operators.at(-1)!] >= precedence[token]) output.push(operators.pop()!);
      operators.push(token);
    }
    previous = raw;
  }
  while (operators.length) {
    const token = operators.pop()!;
    if (token === "(") throw Error("Mismatched parentheses.");
    output.push(token);
  }
  const stack:number[] = [];
  for (const token of output) {
    if (/^\d/.test(token)) stack.push(Number(token));
    else if (token === "u-" || token === "u+") {
      const a = stack.pop();
      if (a === undefined) throw Error("Invalid expression.");
      stack.push(token === "u-" ? -a : a);
    } else {
      const b = stack.pop(), a = stack.pop();
      if (a === undefined || b === undefined) throw Error("Invalid expression.");
      if (token === "+") stack.push(a+b);
      else if (token === "-") stack.push(a-b);
      else if (token === "*") stack.push(a*b);
      else if (token === "/") { if (!b) throw Error("Division by zero."); stack.push(a/b); }
      else stack.push(a%b);
    }
  }
  if (stack.length !== 1 || !Number.isFinite(stack[0])) throw Error("Invalid expression.");
  return Number(stack[0].toFixed(8));
}
export const toolRegistry:Record<string,ToolDef>={
calculator:{description:"Safely evaluate basic arithmetic.",parameters:{type:"object",properties:{expression:{type:"string"}},required:["expression"],additionalProperties:false},execute:async raw=>{const a=calc.parse(raw);return{ok:true,output:{expression:a.expression,result:calculate(a.expression)}};}},
get_current_datetime:{description:"Get current server date and time in ISO UTC format.",parameters:{type:"object",properties:{},additionalProperties:false},execute:async()=>({ok:true,output:{iso:new Date().toISOString(),timezone:"UTC"}})},
list_tasks:{description:"List the latest tasks saved in Orbit's PostgreSQL task database when the user asks to view or check tasks.",parameters:{type:"object",properties:{},additionalProperties:false},execute:async()=>{if(!process.env.POSTGRES_URL)return{ok:false,output:"Task storage is not configured."};const r=await sql`SELECT id,title,due_date,notes,created_at FROM orbit_tasks ORDER BY created_at DESC LIMIT 100`;return{ok:true,output:{tasks:r.rows,count:r.rows.length}};}},create_task:{description:"Create a task in Orbit's PostgreSQL task database. Only when explicitly requested.",parameters:{type:"object",properties:{title:{type:"string"},dueDate:{type:"string"},notes:{type:"string"}},required:["title"],additionalProperties:false},execute:async raw=>{const a=task.parse(raw);if(!process.env.POSTGRES_URL)return{ok:false,output:"Task storage not configured. Add POSTGRES_URL and run db/schema.sql."};const r=await sql`INSERT INTO orbit_tasks(title,due_date,notes) VALUES(${a.title},${a.dueDate??null},${a.notes??null}) RETURNING id,title,due_date,created_at`;return{ok:true,output:r.rows[0]};}},
web_search:{description:"Search current information on the web using Tavily.",parameters:{type:"object",properties:{query:{type:"string"}},required:["query"],additionalProperties:false},execute:async raw=>{const a=search.parse(raw);if(!process.env.TAVILY_API_KEY)return{ok:false,output:"Web search is not configured. Add TAVILY_API_KEY."};const r=await fetch("https://api.tavily.com/search",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({api_key:process.env.TAVILY_API_KEY,query:a.query,search_depth:"basic",max_results:5})});if(!r.ok)throw Error("Search provider returned "+r.status);const d=await r.json();return{ok:true,output:d.results??[]};}},
analyze_data:{description:"Analyze numeric values using sum, average, min, max, or count.",parameters:{type:"object",properties:{values:{type:"array",items:{type:"number"}},operation:{type:"string",enum:["sum","average","min","max","count"]}},required:["values","operation"],additionalProperties:false},execute:async raw=>{const a=data.parse(raw),sum=a.values.reduce((x,y)=>x+y,0),result=a.operation==="sum"?sum:a.operation==="average"?sum/a.values.length:a.operation==="min"?Math.min(...a.values):a.operation==="max"?Math.max(...a.values):a.values.length;return{ok:true,output:{operation:a.operation,result,count:a.values.length}};}}
};
export const openAITools=Object.entries(toolRegistry).map(([name,t])=>({type:"function" as const,function:{name,description:t.description,parameters:t.parameters}}));