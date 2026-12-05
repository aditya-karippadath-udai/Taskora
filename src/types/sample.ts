export type SamplePriority = 'p1' | 'p2' | 'p3' | 'p4';

export interface SampleTask {
  id: string;
  title: string;
  project: string;
  projectColor: string;
  dueLabel: string;
  priority: SamplePriority;
  status: 'pending' | 'overdue' | 'completed';
  description: string;
  labels: string[];
}

export interface SampleProject {
  id: string;
  name: string;
  color: string;
  sampleTaskCount: number;
  isFavorite: boolean;
  description: string;
}

export interface SampleProductivityMetric {
  label: string;
  completed: number;
  planned: number;
}
