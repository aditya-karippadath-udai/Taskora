export interface Label {
  id: string;
  name: string;
  color: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  taskCount: number;
}

export interface CreateLabelInput {
  name: string;
  color?: string;
  description?: string | null;
}

export interface UpdateLabelInput {
  id: string;
  name?: string;
  color?: string;
  description?: string | null;
}
