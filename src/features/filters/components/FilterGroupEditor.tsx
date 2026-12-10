import {FolderPlus, Plus, Trash2} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {IconButton} from '@/components/ui/icon-button';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type {
  FilterConditionItem,
  FilterConditionNode,
  FilterField,
  FilterLogic,
} from '@/features/filters/types/filter';
import type {Label} from '@/features/labels/types/label';
import type {Project, Section} from '@/features/projects/types/project';
import {cn} from '@/utils/cn';

const FIELD_OPTIONS: {value: FilterField; label: string}[] = [
  {value: 'priority', label: 'Priority'},
  {value: 'status', label: 'Status'},
  {value: 'due_date', label: 'Due Date'},
  {value: 'project', label: 'Project'},
  {value: 'section', label: 'Section'},
  {value: 'label', label: 'Label'},
  {value: 'keyword', label: 'Keyword'},
  {value: 'recurring', label: 'Recurring'},
  {value: 'reminder', label: 'Reminder'},
  {value: 'favorite', label: 'Favorite'},
  {value: 'duration', label: 'Estimated Duration'},
  {value: 'created_date', label: 'Created Date'},
  {value: 'completed_date', label: 'Completed Date'},
];

const OPERATORS_BY_FIELD: Record<FilterField, {value: string; label: string}[]> = {
  keyword: [
    {value: 'contains', label: 'contains'},
    {value: 'not_contains', label: 'does not contain'},
    {value: 'equals', label: 'equals exactly'},
  ],
  priority: [
    {value: 'is', label: 'is'},
    {value: 'at_least', label: 'at least'},
    {value: 'is_not', label: 'is not'},
  ],
  status: [
    {value: 'is', label: 'is'},
    {value: 'is_not', label: 'is not'},
  ],
  due_date: [
    {value: 'is', label: 'is'},
    {value: 'overdue_gt_days', label: 'overdue by more than (days)'},
    {value: 'before', label: 'before date'},
    {value: 'after', label: 'after date'},
    {value: 'between', label: 'between dates'},
    {value: 'is_empty', label: 'has no due date'},
  ],
  project: [
    {value: 'is', label: 'is'},
    {value: 'is_not', label: 'is not'},
    {value: 'is_empty', label: 'is Inbox (no project)'},
  ],
  section: [
    {value: 'is', label: 'is'},
    {value: 'is_not', label: 'is not'},
    {value: 'is_empty', label: 'has no section'},
  ],
  label: [
    {value: 'has', label: 'has label'},
    {value: 'not_has', label: 'does not have label'},
    {value: 'is_empty', label: 'has no labels'},
  ],
  recurring: [{value: 'is', label: 'is'}],
  reminder: [
    {value: 'has_active', label: 'has active reminder'},
    {value: 'none', label: 'has no active reminder'},
  ],
  favorite: [{value: 'is', label: 'is'}],
  duration: [
    {value: 'gt', label: 'greater than (minutes)'},
    {value: 'gte', label: 'at least (minutes)'},
    {value: 'lt', label: 'less than (minutes)'},
    {value: 'lte', label: 'at most (minutes)'},
    {value: 'eq', label: 'equals (minutes)'},
    {value: 'is_empty', label: 'has no duration'},
  ],
  created_date: [
    {value: 'is', label: 'is'},
    {value: 'before', label: 'before date'},
    {value: 'after', label: 'after date'},
    {value: 'between', label: 'between dates'},
  ],
  completed_date: [
    {value: 'is', label: 'is'},
    {value: 'before', label: 'before date'},
    {value: 'after', label: 'after date'},
    {value: 'between', label: 'between dates'},
    {value: 'is_empty', label: 'not completed'},
  ],
};

export function createDefaultCondition(field: FilterField = 'priority'): FilterConditionItem {
  const id = crypto.randomUUID();
  switch (field) {
    case 'keyword':
      return {kind: 'condition', id, field, operator: 'contains', value: ''};
    case 'priority':
      return {kind: 'condition', id, field, operator: 'is', value: 1};
    case 'status':
      return {kind: 'condition', id, field, operator: 'is', value: 'active'};
    case 'due_date':
      return {kind: 'condition', id, field, operator: 'is', value: 'today'};
    case 'project':
      return {kind: 'condition', id, field, operator: 'is', value: 'inbox'};
    case 'section':
      return {kind: 'condition', id, field, operator: 'is_empty', value: null};
    case 'label':
      return {kind: 'condition', id, field, operator: 'is_empty', value: null};
    case 'recurring':
      return {kind: 'condition', id, field, operator: 'is', value: true};
    case 'reminder':
      return {kind: 'condition', id, field, operator: 'has_active', value: null};
    case 'favorite':
      return {kind: 'condition', id, field, operator: 'is', value: true};
    case 'duration':
      return {kind: 'condition', id, field, operator: 'gt', value: 60};
    case 'created_date':
    case 'completed_date':
      return {kind: 'condition', id, field, operator: 'is', value: 'this_week'};
  }
}

interface FilterGroupEditorProps {
  logic: FilterLogic;
  conditions: FilterConditionNode[];
  onLogicChange: (logic: FilterLogic) => void;
  onConditionsChange: (conditions: FilterConditionNode[]) => void;
  projects: Project[];
  sections: Section[];
  labels: Label[];
  depth?: number;
  onRemoveSelf?: () => void;
}

export function FilterGroupEditor({
  logic,
  conditions,
  onLogicChange,
  onConditionsChange,
  projects,
  sections,
  labels,
  depth = 0,
  onRemoveSelf,
}: FilterGroupEditorProps) {
  const activeProjects = projects.filter((p) => p.deletedAt === null && !p.isArchived);
  const sectionProjectNames = new Map(projects.map((p) => [p.id, p.name]));

  const updateNodeAt = (index: number, nextNode: FilterConditionNode) => {
    const next = [...conditions];
    next[index] = nextNode;
    onConditionsChange(next);
  };

  const removeNodeAt = (index: number) => {
    onConditionsChange(conditions.filter((_, idx) => idx !== index));
  };

  const handleFieldChange = (index: number, nextField: FilterField) => {
    const fresh = createDefaultCondition(nextField);
    if (nextField === 'project' && activeProjects.length > 0) {
      fresh.value = activeProjects[0].id;
    } else if (nextField === 'section' && sections.length > 0) {
      fresh.operator = 'is';
      fresh.value = sections[0].id;
    } else if (nextField === 'label' && labels.length > 0) {
      fresh.operator = 'has';
      fresh.value = labels[0].id;
    }
    updateNodeAt(index, fresh);
  };

  const handleAddCondition = () => {
    onConditionsChange([...conditions, createDefaultCondition('priority')]);
  };

  const handleAddGroup = () => {
    onConditionsChange([
      ...conditions,
      {
        kind: 'group',
        id: crypto.randomUUID(),
        logic: logic === 'all' ? 'any' : 'all',
        conditions: [createDefaultCondition('priority')],
      },
    ]);
  };

  return (
    <div
      className={cn(
        'space-y-2.5 rounded-lg border p-3',
        depth === 0
          ? 'border-border-default bg-surface-card'
          : 'border-border-subtle bg-surface-secondary/40',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-content-secondary">Match</span>
          <Select value={logic} onValueChange={(v) => onLogicChange(v as FilterLogic)}>
            <SelectTrigger className="h-7 w-36 text-xs font-medium">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">ALL conditions (AND)</SelectItem>
              <SelectItem value="any">ANY condition (OR)</SelectItem>
            </SelectContent>
          </Select>
          {depth > 0 && (
            <span className="font-mono text-[11px] text-content-muted">Nested Group</span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleAddCondition}
            className="h-7 px-2 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Condition
          </Button>
          {depth < 3 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleAddGroup}
              className="h-7 px-2 text-xs"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Group
            </Button>
          )}
          {onRemoveSelf && (
            <IconButton
              label="Remove group"
              size="sm"
              onClick={onRemoveSelf}
              className="text-status-danger"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </IconButton>
          )}
        </div>
      </div>

      {conditions.length === 0 ? (
        <p className="rounded-md border border-dashed border-border-default px-3 py-3 text-center text-xs text-content-muted">
          No conditions in this group yet. Add a condition to narrow results.
        </p>
      ) : (
        <div className="space-y-2">
          {conditions.map((node, index) => {
            if (node.kind === 'group') {
              return (
                <FilterGroupEditor
                  key={node.id}
                  logic={node.logic}
                  conditions={node.conditions}
                  onLogicChange={(nextLogic) => updateNodeAt(index, {...node, logic: nextLogic})}
                  onConditionsChange={(nextChildren) =>
                    updateNodeAt(index, {...node, conditions: nextChildren})
                  }
                  projects={projects}
                  sections={sections}
                  labels={labels}
                  depth={depth + 1}
                  onRemoveSelf={() => removeNodeAt(index)}
                />
              );
            }

            const opOptions = OPERATORS_BY_FIELD[node.field];
            return (
              <div
                key={node.id}
                className="flex flex-wrap items-center gap-2 rounded-md border border-border-subtle bg-surface-main/70 p-2"
              >
                {/* Field */}
                <Select
                  value={node.field}
                  onValueChange={(val) => handleFieldChange(index, val as FilterField)}
                >
                  <SelectTrigger className="h-8 w-36 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FIELD_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Operator */}
                <Select
                  value={node.operator}
                  onValueChange={(nextOp) => {
                    let nextValue = node.value;
                    if (nextOp === 'is_empty' || nextOp === 'has_active' || nextOp === 'none') {
                      nextValue = null;
                    } else if (nextOp === 'between') {
                      nextValue = {start: '2026-12-01', end: '2026-12-31'};
                    } else if (nextOp === 'overdue_gt_days') {
                      nextValue = 3;
                    } else if (nextOp === 'before' || nextOp === 'after') {
                      nextValue = '2026-12-31';
                    } else if (
                      (node.field === 'due_date' ||
                        node.field === 'created_date' ||
                        node.field === 'completed_date') &&
                      (typeof node.value !== 'string' || node.value === '')
                    ) {
                      nextValue = 'today';
                    } else if (
                      node.field === 'project' &&
                      (!node.value || typeof node.value !== 'string')
                    ) {
                      nextValue = activeProjects[0]?.id ?? 'inbox';
                    } else if (
                      node.field === 'section' &&
                      (!node.value || typeof node.value !== 'string')
                    ) {
                      nextValue = sections[0]?.id ?? '';
                    } else if (
                      node.field === 'label' &&
                      (!node.value || typeof node.value !== 'string')
                    ) {
                      nextValue = labels[0]?.id ?? '';
                    } else if (node.field === 'duration' && typeof node.value !== 'number') {
                      nextValue = 60;
                    }
                    updateNodeAt(index, {...node, operator: nextOp, value: nextValue});
                  }}
                >
                  <SelectTrigger className="h-8 w-44 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {opOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Dynamic Value Control */}
                {renderValueControl(
                  node,
                  (nextValue) => updateNodeAt(index, {...node, value: nextValue}),
                  activeProjects,
                  sections,
                  sectionProjectNames,
                  labels,
                )}

                <IconButton
                  label="Remove condition"
                  size="sm"
                  onClick={() => removeNodeAt(index)}
                  className="ml-auto text-content-muted hover:text-status-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButton>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function renderValueControl(
  node: FilterConditionItem,
  onChange: (value: unknown) => void,
  projects: Project[],
  sections: Section[],
  sectionProjectNames: Map<string, string>,
  labels: Label[],
) {
  if (node.operator === 'is_empty' || node.operator === 'has_active' || node.operator === 'none') {
    return null;
  }

  switch (node.field) {
    case 'keyword':
      return (
        <Input
          value={String(node.value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Text to match..."
          className="h-8 min-w-40 flex-1 text-xs"
        />
      );

    case 'priority':
      return (
        <Select
          value={String(Array.isArray(node.value) ? (node.value[0] ?? 1) : (node.value ?? 1))}
          onValueChange={(v) => onChange(Number(v))}
        >
          <SelectTrigger className="h-8 w-36 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">P1 · Urgent</SelectItem>
            <SelectItem value="2">P2 · High</SelectItem>
            <SelectItem value="3">P3 · Medium</SelectItem>
            <SelectItem value="4">P4 · Low</SelectItem>
          </SelectContent>
        </Select>
      );

    case 'status':
      return (
        <Select value={String(node.value ?? 'active')} onValueChange={onChange}>
          <SelectTrigger className="h-8 w-36 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active (To Do)</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
      );

    case 'due_date':
    case 'created_date':
    case 'completed_date': {
      if (node.operator === 'overdue_gt_days') {
        return (
          <Input
            type="number"
            min={0}
            max={3650}
            value={Number(node.value ?? 3)}
            onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
            className="h-8 w-24 text-xs font-mono tabular-nums"
          />
        );
      }
      if (node.operator === 'between') {
        const range = (node.value as {start?: string; end?: string} | null) ?? {};
        return (
          <div className="flex items-center gap-1.5">
            <Input
              type="date"
              value={range.start ?? ''}
              onChange={(e) => onChange({start: e.target.value, end: range.end ?? e.target.value})}
              className="h-8 w-36 text-xs"
            />
            <span className="text-xs text-content-muted">to</span>
            <Input
              type="date"
              value={range.end ?? ''}
              onChange={(e) =>
                onChange({start: range.start ?? e.target.value, end: e.target.value})
              }
              className="h-8 w-36 text-xs"
            />
          </div>
        );
      }
      if (node.operator === 'before' || node.operator === 'after') {
        return (
          <Input
            type="date"
            value={typeof node.value === 'string' ? node.value : ''}
            onChange={(e) => onChange(e.target.value)}
            className="h-8 w-36 text-xs"
          />
        );
      }
      const presetValues =
        node.field === 'due_date'
          ? [
              {v: 'today', l: 'Today'},
              {v: 'tomorrow', l: 'Tomorrow'},
              {v: 'yesterday', l: 'Yesterday'},
              {v: 'overdue', l: 'Overdue'},
              {v: 'this_week', l: 'This Week'},
              {v: 'next_week', l: 'Next Week'},
              {v: 'this_month', l: 'This Month'},
              {v: 'next_month', l: 'Next Month'},
              {v: 'next_7_days', l: 'Next 7 Days'},
            ]
          : [
              {v: 'today', l: 'Today'},
              {v: 'yesterday', l: 'Yesterday'},
              {v: 'this_week', l: 'This Week'},
              {v: 'this_month', l: 'This Month'},
            ];
      const strVal = typeof node.value === 'string' ? node.value : 'today';
      const isCustomDate = /^\d{4}-\d{2}-\d{2}$/.test(strVal);

      return (
        <div className="flex items-center gap-1.5">
          <Select
            value={isCustomDate ? '__custom__' : strVal}
            onValueChange={(v) => {
              if (v === '__custom__') {
                onChange('2026-12-09');
              } else {
                onChange(v);
              }
            }}
          >
            <SelectTrigger className="h-8 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {presetValues.map((p) => (
                <SelectItem key={p.v} value={p.v}>
                  {p.l}
                </SelectItem>
              ))}
              <SelectItem value="__custom__">Specific Date...</SelectItem>
            </SelectContent>
          </Select>
          {isCustomDate && (
            <Input
              type="date"
              value={strVal}
              onChange={(e) => onChange(e.target.value)}
              className="h-8 w-36 text-xs"
            />
          )}
        </div>
      );
    }

    case 'project':
      return (
        <Select value={String(node.value ?? 'inbox')} onValueChange={onChange}>
          <SelectTrigger className="h-8 w-44 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="inbox">Inbox (No Project)</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );

    case 'section':
      return (
        <Select value={String(node.value ?? '')} onValueChange={onChange}>
          <SelectTrigger className="h-8 w-48 text-xs">
            <SelectValue placeholder="Choose section..." />
          </SelectTrigger>
          <SelectContent>
            {sections.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name} ({sectionProjectNames.get(s.projectId) ?? 'Project'})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );

    case 'label':
      return (
        <Select value={String(node.value ?? '')} onValueChange={onChange}>
          <SelectTrigger className="h-8 w-44 text-xs">
            <SelectValue placeholder="Choose label..." />
          </SelectTrigger>
          <SelectContent>
            {labels.map((l) => (
              <SelectItem key={l.id} value={l.id}>
                #{l.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );

    case 'recurring':
    case 'favorite':
      return (
        <Select
          value={node.value === false ? 'false' : 'true'}
          onValueChange={(v) => onChange(v === 'true')}
        >
          <SelectTrigger className="h-8 w-28 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="true">True</SelectItem>
            <SelectItem value="false">False</SelectItem>
          </SelectContent>
        </Select>
      );

    case 'reminder':
      return null;

    case 'duration':
      return (
        <div className="flex items-center gap-1.5">
          <Input
            type="number"
            min={0}
            max={100800}
            value={Number(node.value ?? 60)}
            onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
            className="h-8 w-24 text-xs font-mono tabular-nums"
          />
          <span className="text-xs text-content-muted">min</span>
        </div>
      );
  }
}
