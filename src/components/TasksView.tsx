import React, { useMemo, useState } from 'react';
import { Calendar, Check, FileText, Flag, Plus, Trash2 } from 'lucide-react';
import type { Language, Paper, TaskFilter, TaskItem, TaskPriority } from '../types/qalami';
import { TRANSLATIONS } from '../utils/i18n';
import { getDateKey, getSmartPaperTitle } from '../utils/textUtils';
import { ANTI_AUTOFILL_INPUT_PROPS } from '../utils/autofillGuard';
import { MivraPixelBurst } from './MivraPixelBurst';
import { PullToRefresh } from './PullToRefresh';

interface TasksViewProps {
  tasks: TaskItem[];
  papers: Paper[];
  lang: Language;
  onSaveTask: (task: TaskItem) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onOpenPaper: (paperId: string) => void;
  onSyncRefresh?: () => Promise<void>;
}

export const TasksView: React.FC<TasksViewProps> = ({
  tasks,
  papers,
  lang,
  onSaveTask,
  onDeleteTask,
  onOpenPaper,
  onSyncRefresh,
}) => {
  const t = TRANSLATIONS[lang];
  const todayKey = getDateKey();
  const [filter, setFilter] = useState<TaskFilter>('today');
  const [newTitle, setNewTitle] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('normal');
  const [dueDate, setDueDate] = useState<string>(todayKey);
  const [linkedPaperId, setLinkedPaperId] = useState<string>('');
  const [burstId, setBurstId] = useState<string | null>(null);

  const paperMap = useMemo(() => {
    const map = new Map<string, Paper>();
    papers.forEach((p) => map.set(p.id, p));
    return map;
  }, [papers]);

  const handleAddTask = async () => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    const now = Date.now();
    const task: TaskItem = {
      id: `task-${now}`,
      title: trimmed,
      completed: false,
      priority,
      dueDate: dueDate || undefined,
      paperId: linkedPaperId || undefined,
      createdAt: now,
    };
    await onSaveTask(task);
    setNewTitle('');
  };

  const handleToggleTask = async (task: TaskItem) => {
    const nextCompleted = !task.completed;
    if (nextCompleted) {
      setBurstId(task.id);
      setTimeout(() => setBurstId((curr) => (curr === task.id ? null : curr)), 600);
    }
    await onSaveTask({
      ...task,
      completed: nextCompleted,
      completedAt: nextCompleted ? Date.now() : undefined,
    });
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((tk) => {
      if (filter === 'today') {
        return !tk.dueDate || tk.dueDate <= todayKey;
      }
      if (filter === 'upcoming') {
        return Boolean(tk.dueDate && tk.dueDate > todayKey);
      }
      if (filter === 'linked') {
        return Boolean(tk.paperId && paperMap.has(tk.paperId));
      }
      if (filter === 'high') {
        return tk.priority === 'high';
      }
      return true;
    });
  }, [tasks, filter, todayKey, paperMap]);

  const activeTasks = filteredTasks.filter((tk) => !tk.completed);
  const completedTasks = filteredTasks.filter((tk) => tk.completed);

  const dailyProgress = useMemo(() => {
    const todayTasks = tasks.filter((tk) => !tk.dueDate || tk.dueDate === todayKey);
    if (todayTasks.length === 0) return { done: 0, total: 0, pct: 0 };
    const done = todayTasks.filter((tk) => tk.completed).length;
    return { done, total: todayTasks.length, pct: Math.round((done / todayTasks.length) * 100) };
  }, [tasks, todayKey]);

  const priorityColor = (p: TaskPriority) => {
    if (p === 'high') return '#E05D6F';
    if (p === 'medium') return '#D99B38';
    return 'var(--q-muted)';
  };

  const renderTaskRow = (task: TaskItem) => {
    const linkedPaper = task.paperId ? paperMap.get(task.paperId) : undefined;
    const paperTitle = linkedPaper
      ? getSmartPaperTitle(linkedPaper.title, linkedPaper.plainText, t.autoEmptyPaper).displayTitle
      : '';

    return (
      <div
        key={task.id}
        className="q-press flex items-start justify-between gap-3 rounded-2xl px-4 py-3.5 transition-colors"
        style={{
          backgroundColor: 'var(--q-card)',
          border: '1px solid var(--q-border)',
          opacity: task.completed ? 0.72 : 1,
        }}
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => handleToggleTask(task)}
            aria-label={task.title}
            className="relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors"
            style={{
              backgroundColor: task.completed ? '#2563EB' : 'transparent',
              border: task.completed ? '1.5px solid #2563EB' : '1.5px solid var(--q-muted)',
            }}
          >
            {task.completed && <Check className="h-3.5 w-3.5 text-white" />}
            <MivraPixelBurst active={burstId === task.id} />
          </button>

          <div className="min-w-0 flex-1 space-y-1.5">
            <p
              className={`text-sm font-medium leading-snug ${
                task.completed ? 'line-through' : ''
              }`}
              style={{ color: 'var(--q-ink)' }}
            >
              {task.title}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 text-xs" style={{ color: 'var(--q-muted)' }}>
              <span className="inline-flex items-center gap-1" style={{ color: priorityColor(task.priority) }}>
                <Flag className="h-3 w-3" />
                <span>{t.tasks.priorities[task.priority]}</span>
              </span>

              {task.dueDate && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="h-3 w-3" />
                  <span>{task.dueDate}</span>
                </span>
              )}

              {linkedPaper && (
                <button
                  type="button"
                  onClick={() => onOpenPaper(linkedPaper.id)}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors"
                  style={{
                    backgroundColor: 'rgba(37, 99, 235, 0.13)',
                    color: '#3B82F6',
                  }}
                >
                  <FileText className="h-3 w-3" />
                  <span className="truncate max-w-[160px]">{paperTitle}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onDeleteTask(task.id)}
          aria-label={`Delete ${task.title}`}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:text-rose-400"
          style={{ color: 'var(--q-muted)' }}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  };

  return (
    <div>
      {/* Strictly Pinned Sticky Top Header */}
      <header
        className="sticky top-0 lg:top-16 z-30 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 pb-3"
        style={{
          backgroundColor: 'var(--q-bg)',
          borderBottom: '1px solid var(--q-hairline)',
          paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: 'var(--q-ink)' }}>
              {t.tasks.title}
            </h1>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--q-muted)' }}>
              {t.tasks.subtitle}
            </p>
          </div>

          {/* Daily Completion Progress Bar */}
          <div
            className="w-full sm:w-56 rounded-xl px-3.5 py-2.5 space-y-1.5"
            style={{
              backgroundColor: 'var(--q-card)',
              border: '1px solid var(--q-border)',
            }}
          >
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span style={{ color: 'var(--q-muted)' }}>{t.tasks.dailyProgress}</span>
              <span className="font-semibold" style={{ color: '#3B82F6' }}>
                {dailyProgress.done} / {dailyProgress.total}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--q-bg)' }}>
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${dailyProgress.pct}%`, backgroundColor: '#2563EB' }}
              />
            </div>
          </div>
        </div>
      </header>

      <PullToRefresh onRefresh={onSyncRefresh} lang={lang}>
        <div className="space-y-6 pt-4">

      {/* Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar" role="tablist">
        {(['today', 'upcoming', 'linked', 'high'] as TaskFilter[]).map((key) => {
          const active = filter === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(key)}
              className="min-h-[38px] rounded-full px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              style={{
                backgroundColor: active ? '#2563EB' : 'var(--q-card)',
                color: active ? '#FFFFFF' : 'var(--q-ink)',
                border: active ? '1px solid #2563EB' : '1px solid var(--q-border)',
              }}
            >
              {t.tasks.filters[key]}
            </button>
          );
        })}
      </div>

      {/* Quick Add Task Composer (non-form wrapper + single-line textarea to prevent mobile autofill bars) */}
      <div
        data-testid="tasks-quick-add-box"
        className="rounded-2xl p-4 space-y-3"
        style={{
          backgroundColor: 'var(--q-card)',
          border: '1px solid var(--q-border)',
        }}
      >
        <div className="flex items-center gap-2.5">
          <textarea
            rows={1}
            data-testid="tasks-add-textarea"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleAddTask();
              }
            }}
            placeholder={t.tasks.addTaskPlaceholder}
            aria-label={t.tasks.addTaskPlaceholder}
            {...ANTI_AUTOFILL_INPUT_PROPS}
            autoCorrect="on"
            name="qalami-task-note"
            inputMode="text"
            className="flex-1 bg-transparent text-sm outline-none py-1.5 resize-none overflow-hidden leading-snug"
            style={{ color: 'var(--q-ink)' }}
          />
          <button
            type="button"
            data-testid="tasks-add-submit-btn"
            onClick={() => void handleAddTask()}
            className="q-press inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-xs font-medium text-white shrink-0"
            style={{ backgroundColor: '#2563EB' }}
          >
            <Plus className="h-4 w-4" />
            <span>{t.tasks.addTaskBtn}</span>
          </button>
        </div>

        <div
          className="pt-2.5 flex flex-wrap items-center gap-2.5 text-xs"
          style={{ borderTop: '1px solid var(--q-hairline)' }}
        >
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            aria-label={t.tasks.priorityLabel}
            className="rounded-lg px-2.5 py-1.5 outline-none"
            style={{
              backgroundColor: 'var(--q-bg)',
              border: '1px solid var(--q-border)',
              color: 'var(--q-ink)',
            }}
          >
            <option value="high">{t.tasks.priorities.high}</option>
            <option value="medium">{t.tasks.priorities.medium}</option>
            <option value="normal">{t.tasks.priorities.normal}</option>
          </select>

          <input
            type="date"
            {...ANTI_AUTOFILL_INPUT_PROPS}
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label={t.tasks.dueDateLabel}
            className="rounded-lg px-2.5 py-1.5 outline-none tabular-nums"
            style={{
              backgroundColor: 'var(--q-bg)',
              border: '1px solid var(--q-border)',
              color: 'var(--q-ink)',
            }}
          />

          <select
            value={linkedPaperId}
            onChange={(e) => setLinkedPaperId(e.target.value)}
            aria-label={t.tasks.linkPaperLabel}
            className="rounded-lg px-2.5 py-1.5 outline-none max-w-[220px]"
            style={{
              backgroundColor: 'var(--q-bg)',
              border: '1px solid var(--q-border)',
              color: 'var(--q-ink)',
            }}
          >
            <option value="">{t.tasks.noPaperLink}</option>
            {papers.map((p) => (
              <option key={p.id} value={p.id}>
                {getSmartPaperTitle(p.title, p.plainText, t.autoEmptyPaper).displayTitle}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Active & Completed Sections */}
      {activeTasks.length === 0 && completedTasks.length === 0 ? (
        <div
          className="rounded-2xl p-8 text-center text-sm"
          style={{
            backgroundColor: 'var(--q-card)',
            border: '1px solid var(--q-border)',
            color: 'var(--q-muted)',
          }}
        >
          {t.tasks.emptyTasks}
        </div>
      ) : (
        <div className="space-y-6">
          {activeTasks.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold" style={{ color: 'var(--q-muted)' }}>
                {t.tasks.activeSection} ({activeTasks.length})
              </h2>
              <div className="space-y-2">{activeTasks.map(renderTaskRow)}</div>
            </section>
          )}

          {completedTasks.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold" style={{ color: 'var(--q-muted)' }}>
                {t.tasks.completedSection} ({completedTasks.length})
              </h2>
              <div className="space-y-2">{completedTasks.map(renderTaskRow)}</div>
            </section>
          )}
        </div>
      )}
        </div>
      </PullToRefresh>
    </div>
  );
};
