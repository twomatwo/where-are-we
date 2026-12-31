export type Phase = 'draft' | 'active' | 'archived'
export type State = 'pending' | 'running' | 'blocked' | 'done'
export type Status = Exclude<State,'pending'> | 'draft' | 'ready' | 'waiting'
export interface Progress { current: number; total: number; unit: string; updated_at: string; stale: boolean }
export interface Task {
  id: string
  title: string
  accept: string
  needs: string[]
  status: Status
  state?: State
  checklist?: string[]
  summary?: string
  reason?: string
  artifacts?: string[]
  references?: string[]
  detail?: string
  flow?: string
  child?: Flow
  progress?: Progress
  progressError?: string
  display?: Display
  displayError?: string
}
export interface Flow {
  id: string
  path: string // e.g. latency/flows/sampling
  title: string
  body: string
  phase: Phase
  tasks: Task[]
  done: number // direct children
  blocked: number // all blocked leaves
  revision: string // shared by whole tree
}
export interface Entry { id: string; title: string; phase?: Phase; error?: string }

export interface Project { id: string; name: string }
export type Widget =
  | {type:'progress'; label:string; current:number; total:number; unit:string}
  | {type:'metric'; label:string; value:string|number; unit?:string}
  | {type:'chart'; label:string; values:number[]; x_label?:string; unit?:string; threshold?:number}
  | {type:'text'; label:string; text:string}
  | {type:'table'; label:string; columns:string[]; rows:(string|number)[][]}
  | {type:'image'; label:string; src:string}
export interface Display {version:1; updated_at:string; stale:boolean; widgets:Widget[]}
