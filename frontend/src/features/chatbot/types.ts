export type Block = {
  kind: 'kpi' | 'bar' | 'line' | 'area' | 'stacked' | 'scatter' | 'donut' | 'table'; title: string; unit: 'currency' | 'percent' | 'number';
  labels: string[]; series: { name: string; data: (number | string | null)[] }[]; formats?: string[];
};
export type Message = { id: string; role: 'user' | 'assistant'; text: string; visuals?: Block[]; sources?: string[]; followUps?: string[]; sql?: string; error?: boolean };
export type Conversation = { id: string; title: string; messages: Message[] };
