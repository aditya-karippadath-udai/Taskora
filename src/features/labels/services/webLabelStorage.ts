import type {CreateLabelInput, Label, UpdateLabelInput} from '@/features/labels/types/label';
import {validateHexColor, validateLabelName} from '@/features/projects/utils/projectMeta';
import type {Task} from '@/features/tasks/types/task';
import {
  hydrateLabel,
  hydrateTask,
  readLabels,
  readTaskLabelLinks,
  readTasks,
  writeLabels,
  writeTaskLabelLinks,
} from '@/services/webStorageCore';

function labelNameExists(labels: Label[], name: string, excludeId?: string): boolean {
  const lower = name.toLowerCase();
  return labels.some((l) => l.id !== excludeId && l.name.toLowerCase() === lower);
}

export const webLabelStorage = {
  createLabel(input: CreateLabelInput): Label {
    const labels = readLabels();
    const name = validateLabelName(input.name);
    if (labelNameExists(labels, name)) {
      throw new Error(`A label named "${name}" already exists.`);
    }

    const color = validateHexColor(input.color);
    const now = new Date().toISOString();
    const label: Label = {
      id: crypto.randomUUID(),
      name,
      color,
      description: input.description?.trim() || null,
      createdAt: now,
      updatedAt: now,
      taskCount: 0,
    };

    labels.push(label);
    writeLabels(labels);
    return hydrateLabel(label, readTasks(), readTaskLabelLinks());
  },

  getLabels(): Label[] {
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    return readLabels()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((label) => hydrateLabel(label, tasks, links));
  },

  updateLabel(input: UpdateLabelInput): Label {
    const labels = readLabels();
    const index = labels.findIndex((l) => l.id === input.id);
    if (index === -1) {
      throw new Error('Label not found.');
    }

    const existing = {...labels[index]};
    if (input.name !== undefined) {
      const nextName = validateLabelName(input.name);
      if (labelNameExists(labels, nextName, existing.id)) {
        throw new Error(`A label named "${nextName}" already exists.`);
      }
      existing.name = nextName;
    }
    if (input.color !== undefined) {
      existing.color = validateHexColor(input.color);
    }
    if (input.description !== undefined) {
      existing.description = input.description?.trim() || null;
    }
    existing.updatedAt = new Date().toISOString();
    labels[index] = existing;
    writeLabels(labels);
    return hydrateLabel(existing, readTasks(), readTaskLabelLinks());
  },

  deleteLabel(id: string): void {
    const labels = readLabels();
    if (!labels.some((l) => l.id === id)) {
      throw new Error('Label not found.');
    }
    writeLabels(labels.filter((l) => l.id !== id));
    writeTaskLabelLinks(readTaskLabelLinks().filter((link) => link.labelId !== id));
  },

  assignLabelToTask(taskId: string, labelId: string): Task {
    const tasks = readTasks();
    const task = tasks.find((t) => t.id === taskId);
    if (!task) {
      throw new Error('Task not found.');
    }
    if (task.deletedAt !== null) {
      throw new Error('Cannot assign a label to a deleted task.');
    }
    const labels = readLabels();
    if (!labels.some((l) => l.id === labelId)) {
      throw new Error('Label not found.');
    }

    const links = readTaskLabelLinks();
    if (!links.some((link) => link.taskId === taskId && link.labelId === labelId)) {
      links.push({taskId, labelId, createdAt: new Date().toISOString()});
      writeTaskLabelLinks(links);
    }
    return hydrateTask(tasks, task, links, labels);
  },

  removeLabelFromTask(taskId: string, labelId: string): Task {
    const tasks = readTasks();
    const task = tasks.find((t) => t.id === taskId);
    if (!task) {
      throw new Error('Task not found.');
    }
    const nextLinks = readTaskLabelLinks().filter(
      (link) => !(link.taskId === taskId && link.labelId === labelId),
    );
    writeTaskLabelLinks(nextLinks);
    return hydrateTask(tasks, task, nextLinks, readLabels());
  },

  getTasksByLabel(labelId: string): Task[] {
    const labels = readLabels();
    if (!labels.some((l) => l.id === labelId)) {
      throw new Error('Label not found.');
    }
    const tasks = readTasks();
    const links = readTaskLabelLinks();
    const matchingTaskIds = new Set(
      links.filter((link) => link.labelId === labelId).map((link) => link.taskId),
    );
    return tasks
      .filter((t) => matchingTaskIds.has(t.id) && t.deletedAt === null && t.parentTaskId === null)
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'todo' ? -1 : 1;
        }
        return a.priority - b.priority || a.position - b.position;
      })
      .map((t) => hydrateTask(tasks, t, links, labels));
  },
};
