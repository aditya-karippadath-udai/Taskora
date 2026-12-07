import {beforeEach, describe, expect, it} from 'vitest';
import {webLabelStorage} from '@/features/labels/services/webLabelStorage';
import {webProjectStorage} from '@/features/projects/services/webProjectStorage';
import {taskService} from '@/features/tasks/services/taskService';
import {naturalLanguageService} from '@/features/tasks/services/naturalLanguageService';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('Taskora Phase 5 Natural Language Task Creation', () => {
  let workProjectId = '';
  let backendProjectId = '';
  let backendApiProjectId = '';
  let csProjectId = '';
  let codeReviewSectionId = '';
  let bugsSectionId = '';
  let studyLabelId = '';
  let readingLabelId = '';
  let urgentLabelId = '';

  const fixedCtx = {
    referenceDate: '2026-12-06', // Sunday
    referenceTime: '09:00',
    dateOrder: 'auto' as const,
  };

  beforeEach(() => {
    const memoryStorage = new MemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      value: memoryStorage,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {localStorage: memoryStorage},
      writable: true,
      configurable: true,
    });

    workProjectId = webProjectStorage.createProject({name: 'Work', color: '#3B82F6'}).id;
    backendProjectId = webProjectStorage.createProject({name: 'Backend', color: '#10B981'}).id;
    backendApiProjectId = webProjectStorage.createProject({
      name: 'Backend API',
      color: '#6366F1',
    }).id;
    csProjectId = webProjectStorage.createProject({name: 'Computer Science', color: '#8B5CF6'}).id;

    codeReviewSectionId = webProjectStorage.createSection({
      projectId: workProjectId,
      name: 'Code Review',
    }).id;
    bugsSectionId = webProjectStorage.createSection({
      projectId: backendProjectId,
      name: 'Bugs',
    }).id;

    studyLabelId = webLabelStorage.createLabel({name: 'Study', color: '#10B981'}).id;
    readingLabelId = webLabelStorage.createLabel({name: 'Reading', color: '#F59E0B'}).id;
    urgentLabelId = webLabelStorage.createLabel({name: 'Urgent', color: '#EF4444'}).id;
  });

  it('parses relative dates, weekday rules, calendar formats, month/year boundaries, leap years, and date ranges', async () => {
    const today = await naturalLanguageService.parseTask('Buy milk today', fixedCtx);
    expect(today.dueDate).toBe('2026-12-06');
    expect(today.title).toBe('Buy milk');

    const tomorrow = await naturalLanguageService.parseTask(
      'Finish DBMS assignment tomorrow',
      fixedCtx,
    );
    expect(tomorrow.dueDate).toBe('2026-12-07');
    expect(tomorrow.title).toBe('Finish DBMS assignment');

    const dayAfter = await naturalLanguageService.parseTask(
      'Submit form day after tomorrow',
      fixedCtx,
    );
    expect(dayAfter.dueDate).toBe('2026-12-08');

    const yesterday = await naturalLanguageService.parseTask('Review notes yesterday', fixedCtx);
    expect(yesterday.dueDate).toBeNull();
    expect(yesterday.warnings.length).toBeGreaterThan(0);

    const inThreeDays = await naturalLanguageService.parseTask('Deploy build in 3 days', fixedCtx);
    expect(inThreeDays.dueDate).toBe('2026-12-09');

    const inAWeek = await naturalLanguageService.parseTask('Sync team in a week', fixedCtx);
    expect(inAWeek.dueDate).toBe('2026-12-13');

    // Weekday rules: Monday 2026-12-07 -> next Monday is 2026-12-14
    const nextMon = await naturalLanguageService.parseTask(
      'Prepare for Java interview next Monday',
      {referenceDate: '2026-12-07', referenceTime: '09:00', dateOrder: 'auto'},
    );
    expect(nextMon.dueDate).toBe('2026-12-14');

    const thisFri = await naturalLanguageService.parseTask('Demo this Friday', {
      referenceDate: '2026-12-07',
      referenceTime: '09:00',
      dateOrder: 'auto',
    });
    expect(thisFri.dueDate).toBe('2026-12-11');

    // Month boundary rollover (Jan 31 + 1 month -> Feb 28)
    const janRoll = await naturalLanguageService.parseTask('Audit billing in 1 month', {
      referenceDate: '2026-01-31',
      referenceTime: '09:00',
      dateOrder: 'auto',
    });
    expect(janRoll.dueDate).toBe('2026-02-28');

    // Year boundary rollover (Dec 31 + tomorrow -> Jan 1 2027)
    const yearRoll = await naturalLanguageService.parseTask('Kickoff tomorrow', {
      referenceDate: '2026-12-31',
      referenceTime: '09:00',
      dateOrder: 'auto',
    });
    expect(yearRoll.dueDate).toBe('2027-01-01');

    // Deadlines and ISO/slash dates
    const byDec20 = await naturalLanguageService.parseTask(
      'Complete React project by December 20',
      fixedCtx,
    );
    expect(byDec20.deadline).toBe('2026-12-20');

    const iso = await naturalLanguageService.parseTask('Release v2 on 2026-12-24', fixedCtx);
    expect(iso.dueDate).toBe('2026-12-24');

    const dmy = await naturalLanguageService.parseTask('Pay invoice 20/12/2026', fixedCtx);
    expect(dmy.dueDate).toBe('2026-12-20');

    const usOrder = await naturalLanguageService.parseTask('Tax check on 04/05/2026', {
      ...fixedCtx,
      dateOrder: 'month_first',
    });
    expect(usOrder.dueDate).toBe('2026-04-05');

    const ambig = await naturalLanguageService.parseTask('Check report 04/05/2026', fixedCtx);
    expect(ambig.warnings.some((w) => w.toLowerCase().includes('ambiguous'))).toBe(true);

    // Leap year valid vs invalid
    const leapOk = await naturalLanguageService.parseTask('Leap audit 2024-02-29', {
      referenceDate: '2024-02-01',
      referenceTime: '09:00',
      dateOrder: 'auto',
    });
    expect(leapOk.dueDate).toBe('2024-02-29');

    const leapBad = await naturalLanguageService.parseTask('Leap audit 2026-02-29', fixedCtx);
    expect(leapBad.dueDate).toBeNull();
    expect(leapBad.unresolvedExpressions.length).toBeGreaterThan(0);

    // Date range preserves start dueDate and range note without recurring creation
    const range = await naturalLanguageService.parseTask(
      'Workshop between Dec 10 and Dec 15',
      fixedCtx,
    );
    expect(range.dueDate).toBe('2026-12-10');
    expect(range.description).toContain('2026-12-10');
    expect(range.description).toContain('2026-12-15');
  });

  it('parses times, future offsets, durations, and flags vague times without guessing', async () => {
    const t12 = await naturalLanguageService.parseTask('Call mentor at 5 PM', fixedCtx);
    expect(t12.dueTime).toBe('17:00');

    const t12m = await naturalLanguageService.parseTask('Call mentor at 5:30 PM', fixedCtx);
    expect(t12m.dueTime).toBe('17:30');

    const t24 = await naturalLanguageService.parseTask('Standup at 09:00', fixedCtx);
    expect(t24.dueTime).toBe('09:00');

    const t24b = await naturalLanguageService.parseTask('Sync at 14:30', fixedCtx);
    expect(t24b.dueTime).toBe('14:30');

    const noon = await naturalLanguageService.parseTask('Lunch at noon', fixedCtx);
    expect(noon.dueTime).toBe('12:00');

    const midnight = await naturalLanguageService.parseTask('Run backup at midnight', fixedCtx);
    expect(midnight.dueTime).toBe('00:00');

    // "in 2 hours" is future time offset; "for 2 hours" is estimated duration
    const offset = await naturalLanguageService.parseTask('Call client in 2 hours', fixedCtx);
    expect(offset.dueTime).toBe('11:00');
    expect(offset.dueDate).toBe('2026-12-06');
    expect(offset.estimatedDuration).toBeNull();

    const dur = await naturalLanguageService.parseTask(
      'Study operating systems for 2 hours',
      fixedCtx,
    );
    expect(dur.estimatedDuration).toBe(120);
    expect(dur.dueTime).toBeNull();

    const compoundDur = await naturalLanguageService.parseTask('Write tests for 1h 30m', fixedCtx);
    expect(compoundDur.estimatedDuration).toBe(90);

    const vague = await naturalLanguageService.parseTask('Jog tomorrow in the morning', fixedCtx);
    expect(vague.dueDate).toBe('2026-12-07');
    expect(vague.dueTime).toBeNull();
    expect(vague.unresolvedExpressions.length).toBeGreaterThan(0);
  });

  it('extracts priority accurately while preserving ordinary title words like important', async () => {
    const ordinary = await naturalLanguageService.parseTask(
      'Fix important authentication bug',
      fixedCtx,
    );
    expect(ordinary.priority).toBeNull();
    expect(ordinary.title).toBe('Fix important authentication bug');

    const explicitImp = await naturalLanguageService.parseTask(
      'Read chapter 5 tomorrow and mark it as important',
      fixedCtx,
    );
    expect(explicitImp.priority).toBe(2);
    expect(explicitImp.dueDate).toBe('2026-12-07');
    expect(explicitImp.title).toBe('Read chapter 5');

    const urgent = await naturalLanguageService.parseTask(
      'Fix authentication bug in Backend project, urgent',
      fixedCtx,
    );
    expect(urgent.priority).toBe(1);
    expect(urgent.projectId).toBe(backendProjectId);
    expect(urgent.title).toBe('Fix authentication bug');

    const low = await naturalLanguageService.parseTask('Clean archive, low priority', fixedCtx);
    expect(low.priority).toBe(4);

    // Label named "Urgent" should match label without hijacking priority
    const urgentLabel = await naturalLanguageService.parseTask(
      'Deploy fix add the urgent label',
      fixedCtx,
    );
    expect(urgentLabel.labelIds).toEqual([urgentLabelId]);
    expect(urgentLabel.priority).toBeNull();
  });

  it('resolves projects, sections, and labels safely without auto-creating unknown references', async () => {
    const multiWord = await naturalLanguageService.parseTask(
      'Read notes in Computer Science project',
      fixedCtx,
    );
    expect(multiWord.projectId).toBe(csProjectId);

    const exactWins = await naturalLanguageService.parseTask(
      'Patch auth in Backend project',
      fixedCtx,
    );
    expect(exactWins.projectId).toBe(backendProjectId);

    // Ambiguous partial match offers candidates instead of silently picking wrong project
    const ambigProj = await naturalLanguageService.parseTask(
      'Review docs under Back project',
      fixedCtx,
    );
    expect(ambigProj.projectId).toBeNull();
    expect(ambigProj.projectCandidates.map((c) => c.id)).toContain(backendProjectId);
    expect(ambigProj.projectCandidates.map((c) => c.id)).toContain(backendApiProjectId);

    const unknownProj = await naturalLanguageService.parseTask(
      'Plan event under NonExistentProject',
      fixedCtx,
    );
    expect(unknownProj.projectId).toBeNull();
    expect(unknownProj.warnings.length).toBeGreaterThan(0);

    const withSection = await naturalLanguageService.parseTask(
      'Check PR under Work project in Code Review section',
      fixedCtx,
    );
    expect(withSection.projectId).toBe(workProjectId);
    expect(withSection.sectionId).toBe(codeReviewSectionId);

    // Invalid project + section combination cleared cleanly by resolveReferences
    const mismatched = await naturalLanguageService.resolveReferences({
      ...withSection,
      projectId: backendProjectId,
      sectionId: codeReviewSectionId,
    });
    expect(mismatched.sectionId).toBeNull();
    expect(mismatched.warnings.some((w) => w.includes('does not belong'))).toBe(true);

    // Multiple labels deduplicated & unknown label never auto-created
    const multiLabels = await naturalLanguageService.parseTask(
      'Prepare lecture with labels Study, Reading, Study, UnknownTag',
      fixedCtx,
    );
    expect(multiLabels.labelIds).toEqual([studyLabelId, readingLabelId]);
    expect(multiLabels.warnings.some((w) => w.includes('UnknownTag'))).toBe(true);
    expect(webLabelStorage.getLabels()).toHaveLength(3);

    // Context default project & section preserved when omitted from sentence
    const contextual = await naturalLanguageService.previewTask('Write unit tests tomorrow', {
      ...fixedCtx,
      defaultProjectId: backendProjectId,
      defaultSectionId: bugsSectionId,
    });
    expect(contextual.projectId).toBe(backendProjectId);
    expect(contextual.sectionId).toBe(bugsSectionId);
    expect(contextual.dueDate).toBe('2026-12-07');
  });

  it('handles combined sentences, prevents empty titles, and persists confirmed tasks & NL updates', async () => {
    const combined = await naturalLanguageService.previewTask(
      'Create a task to review pull requests next Friday under Work project',
      fixedCtx,
    );
    expect(combined.title).toBe('review pull requests');
    expect(combined.dueDate).toBe('2026-12-11');
    expect(combined.projectId).toBe(workProjectId);

    const metaOnly = await naturalLanguageService.parseTask('tomorrow at 5 PM', fixedCtx);
    expect(metaOnly.title.trim().length).toBeGreaterThan(0);

    const rich = await naturalLanguageService.previewTask(
      'Study operating systems for 2 hours tomorrow at 5 PM under Computer Science tag as Study, high priority',
      fixedCtx,
    );
    expect(rich.title).toBe('Study operating systems');
    expect(rich.estimatedDuration).toBe(120);
    expect(rich.dueDate).toBe('2026-12-07');
    expect(rich.dueTime).toBe('17:00');
    expect(rich.projectId).toBe(csProjectId);
    expect(rich.labelIds).toEqual([studyLabelId]);
    expect(rich.priority).toBe(2);

    // Persist confirmed task via existing taskService.createTask
    const created = await taskService.createTask({
      title: rich.title,
      description: rich.description,
      priority: rich.priority ?? 4,
      dueDate: rich.dueDate,
      dueTime: rich.dueTime,
      deadline: rich.deadline,
      estimatedDuration: rich.estimatedDuration,
      isFavorite: rich.isFavorite,
      projectId: rich.projectId,
      sectionId: rich.sectionId,
      labelIds: rich.labelIds,
      subtasks: rich.subtasks,
    });

    const reloaded = await taskService.getTask(created.id);
    expect(reloaded.title).toBe('Study operating systems');
    expect(reloaded.dueDate).toBe('2026-12-07');
    expect(reloaded.dueTime).toBe('17:00');
    expect(reloaded.estimatedDuration).toBe(120);
    expect(reloaded.projectId).toBe(csProjectId);
    expect(reloaded.labels.map((l) => l.id)).toEqual([studyLabelId]);

    // Preview NL update does not mutate task until explicitly confirmed
    const updatePreview = await naturalLanguageService.previewUpdate(
      created.id,
      'Move this task to 2026-12-12 at 10:30, urgent',
      fixedCtx,
    );
    expect(updatePreview.proposedDueDate).toBe('2026-12-12');
    expect(updatePreview.proposedDueTime).toBe('10:30');
    expect(updatePreview.proposedPriority).toBe(1);
    expect(updatePreview.changes.length).toBeGreaterThanOrEqual(3);

    const beforeConfirm = await taskService.getTask(created.id);
    expect(beforeConfirm.dueDate).toBe('2026-12-07');
    expect(beforeConfirm.priority).toBe(2);

    const updated = await naturalLanguageService.applyUpdate({
      taskId: created.id,
      dueDate: updatePreview.proposedDueDate,
      dueTime: updatePreview.proposedDueTime,
      priority: updatePreview.proposedPriority ?? undefined,
    });
    expect(updated.dueDate).toBe('2026-12-12');
    expect(updated.dueTime).toBe('10:30');
    expect(updated.priority).toBe(1);

    // Traditional manual creation still works seamlessly
    const manual = await taskService.createTask({
      title: 'Traditional manual task',
      priority: 3,
      dueDate: '2026-12-25',
    });
    expect(manual.title).toBe('Traditional manual task');
    expect(manual.priority).toBe(3);
  });
});
