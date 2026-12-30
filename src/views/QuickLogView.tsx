import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, ChevronDown, RotateCcw, Target, X } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  QuickLogFormState,
  sessionToFormState,
} from '../components/quicklog/formUtils';
import { RoundsSection } from '../components/quicklog/RoundsSection';
import { StickySaveBar } from '../components/quicklog/StickySaveBar';
import { TechniquePickerSection } from '../components/quicklog/TechniquePickerSection';
import { TemplateBar } from '../components/quicklog/TemplateBar';
import { TopicPickerSection } from '../components/quicklog/TopicPickerSection';
import {
  useTrainingActions,
  useTrainingData,
  useTrainingPreferences,
} from '../context/TrainingContext';
import { useElasticOverscroll } from '../hooks/useElasticOverscroll';
import {
  QuickLogPreselect,
  RPE_LABELS,
  SESSION_TYPE_COLORS,
  SESSION_TYPE_LABELS,
  SessionType,
  TopicCategory,
  TrainingSession,
  TrainingTemplate,
} from '../types/training';
import { addDays, getActiveFocusNote, parseISODate, toISODate } from '../utils/analytics';
import { isMmaSession } from '../utils/gymAnalytics';
import { triggerHaptic } from '../utils/haptics';
import { DEFAULT_SESSION_DURATION, DEFAULT_SESSION_RPE } from '../utils/preferences';

interface QuickLogViewProps {
  editingSession: TrainingSession | null;
  preselect?: QuickLogPreselect | null;
  beforeCloseRef?: React.MutableRefObject<(() => boolean) | null>;
  onFinish: () => void;
  onCancel?: () => void;
}

const DRAFT_STORAGE_KEY = 'reflexion_quicklog_draft_v1';
const DRAFT_MAX_AGE_MS = 48 * 60 * 60 * 1000;
const DURATION_PRESETS = [30, 45, 60, 90];
const SESSION_TYPES: SessionType[] = ['technique', 'drill', 'sparring', 'conditioning', 'other'];
const RPE_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

interface StoredDraft extends QuickLogFormState {
  updatedAt: number;
}

function isMeaningfulDraft(
  draft: QuickLogFormState | null,
  defaultDuration: number,
  defaultRpe: number
): boolean {
  if (!draft) return false;
  return (
    draft.topicIds.length > 0 ||
    draft.techniqueIds.length > 0 ||
    draft.notes.trim() !== '' ||
    draft.nextFocus.trim() !== '' ||
    draft.sparringRoundsInput.trim() !== '' ||
    draft.durationInput !== String(defaultDuration) ||
    draft.rpe !== defaultRpe
  );
}

function loadDraftSession(defaultDuration: number, defaultRpe: number): QuickLogFormState | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (
      typeof parsed.updatedAt === 'number' &&
      Date.now() - parsed.updatedAt > DRAFT_MAX_AGE_MS
    ) {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      return null;
    }
    return {
      date: typeof parsed.date === 'string' && parsed.date ? parsed.date : toISODate(new Date()),
      durationInput:
        typeof parsed.durationInput === 'string' ? parsed.durationInput : String(defaultDuration),
      rpe: typeof parsed.rpe === 'number' ? parsed.rpe : defaultRpe,
      sessionTypes:
        Array.isArray(parsed.sessionTypes) && parsed.sessionTypes.length > 0
          ? parsed.sessionTypes
          : ['technique', 'drill'],
      topicIds: Array.isArray(parsed.topicIds) ? parsed.topicIds : [],
      techniqueIds: Array.isArray(parsed.techniqueIds) ? parsed.techniqueIds : [],
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      nextFocus: typeof parsed.nextFocus === 'string' ? parsed.nextFocus : '',
      sparringRoundsInput:
        typeof parsed.sparringRoundsInput === 'string' ? parsed.sparringRoundsInput : '',
      roundDurationInput:
        typeof parsed.roundDurationInput === 'string' ? parsed.roundDurationInput : '',
    };
  } catch {
    return null;
  }
}

function clearDraftSession(): void {
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function arraysMatch(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

export const QuickLogView: React.FC<QuickLogViewProps> = ({
  editingSession,
  preselect,
  beforeCloseRef,
  onFinish,
  onCancel,
}) => {
  const { data, topicMap, techMap } = useTrainingData();
  const preferences = useTrainingPreferences();
  const {
    addSession,
    updateSession,
    addTopic,
    addTechnique,
    saveTemplate,
    deleteTemplate,
    showToast,
    dismissToast,
  } = useTrainingActions();

  const defaultDuration = preferences.defaultDurationMinutes ?? DEFAULT_SESSION_DURATION;
  const defaultRpe = preferences.defaultRpe ?? DEFAULT_SESSION_RPE;

  const todayStr = useMemo(() => toISODate(new Date()), []);
  const yesterdayStr = useMemo(() => toISODate(addDays(new Date(), -1)), []);

  const initialDraft = useMemo(() => {
    if (editingSession || preselect) return null;
    return loadDraftSession(defaultDuration, defaultRpe);
  }, [editingSession, preselect, defaultDuration, defaultRpe]);

  const initialState = useMemo(() => {
    if (editingSession) {
      return sessionToFormState(editingSession, {
        date: todayStr,
        duration: defaultDuration,
        rpe: defaultRpe,
      });
    }
    if (preselect) {
      return sessionToFormState(preselect, {
        date: todayStr,
        duration: defaultDuration,
        rpe: defaultRpe,
      });
    }
    if (initialDraft) {
      return {
        ...initialDraft,
        topicIds: initialDraft.topicIds.filter((id) => topicMap.has(id)),
        techniqueIds: initialDraft.techniqueIds.filter((id) => techMap.has(id)),
      };
    }
    return {
      date: todayStr,
      durationInput: String(defaultDuration),
      rpe: defaultRpe,
      sessionTypes: ['technique', 'drill'] as SessionType[],
      topicIds: [],
      techniqueIds: [],
      notes: '',
      nextFocus: '',
      sparringRoundsInput: '',
      roundDurationInput: '',
    };
  }, [editingSession, preselect, initialDraft, todayStr, defaultDuration, defaultRpe, topicMap, techMap]);

  const [showDraftBanner, setShowDraftBanner] = useState<boolean>(() =>
    isMeaningfulDraft(initialDraft, defaultDuration, defaultRpe)
  );
  const [date, setDate] = useState<string>(initialState.date);
  const [durationInput, setDurationInput] = useState<string>(initialState.durationInput);
  const [durationClampedNote, setDurationClampedNote] = useState<string | null>(null);
  const [rpe, setRpe] = useState<number>(initialState.rpe);
  const [sessionTypes, setSessionTypes] = useState<SessionType[]>(initialState.sessionTypes);
  const [topicIds, setTopicIds] = useState<string[]>(initialState.topicIds);
  const [techniqueIds, setTechniqueIds] = useState<string[]>(initialState.techniqueIds);
  const [notes, setNotes] = useState<string>(initialState.notes);
  const [nextFocus, setNextFocus] = useState<string>(initialState.nextFocus);
  const [sparringRoundsInput, setSparringRoundsInput] = useState<string>(
    initialState.sparringRoundsInput
  );
  const [roundDurationInput, setRoundDurationInput] = useState<string>(
    initialState.roundDurationInput
  );

  const [roundsExpanded, setRoundsExpanded] = useState<boolean>(
    () =>
      initialState.sessionTypes.includes('sparring') ||
      initialState.sparringRoundsInput.trim() !== ''
  );
  const [techniquesExpanded, setTechniquesExpanded] = useState<boolean>(
    () => initialState.techniqueIds.length > 0
  );
  const [notesExpanded, setNotesExpanded] = useState<boolean>(
    () => initialState.notes.trim() !== '' || initialState.nextFocus.trim() !== ''
  );
  const [topicError, setTopicError] = useState(false);
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const topicsSectionRef = useRef<HTMLFieldSetElement>(null);
  const firstTopicRef = useRef<HTMLButtonElement>(null);
  const notesTextareaRef = useRef<HTMLTextAreaElement>(null);
  const syncedSourceKeyRef = useRef<string | null>(null);
  const sheetBodyRef = useRef<HTMLDivElement>(null);
  const sheetContentRef = useRef<HTMLDivElement>(null);
  const submittedRef = useRef(false);
  useElasticOverscroll({
    scrollContainer: sheetBodyRef,
    contentRef: sheetContentRef,
  });

  useEffect(() => {
    const sourceKey = editingSession
      ? `edit:${editingSession.id}`
      : preselect
        ? `pre:${JSON.stringify(preselect)}`
        : 'new';

    if (syncedSourceKeyRef.current === null) {
      syncedSourceKeyRef.current = sourceKey;
      return;
    }
    if (syncedSourceKeyRef.current === sourceKey) return;
    syncedSourceKeyRef.current = sourceKey;

    if (editingSession) {
      const next = sessionToFormState(editingSession, {
        date: todayStr,
        duration: defaultDuration,
        rpe: defaultRpe,
      });
      setShowDraftBanner(false);
      setDate(next.date);
      setDurationInput(next.durationInput);
      setRpe(next.rpe);
      setSessionTypes(next.sessionTypes);
      setTopicIds(next.topicIds);
      setTechniqueIds(next.techniqueIds);
      setNotes(next.notes);
      setNextFocus(next.nextFocus);
      setSparringRoundsInput(next.sparringRoundsInput);
      setRoundDurationInput(next.roundDurationInput);
      setRoundsExpanded(
        next.sessionTypes.includes('sparring') || next.sparringRoundsInput.trim() !== ''
      );
      setTechniquesExpanded(next.techniqueIds.length > 0);
      setNotesExpanded(next.notes.trim() !== '' || next.nextFocus.trim() !== '');
    } else if (preselect) {
      const next = sessionToFormState(preselect, {
        date: todayStr,
        duration: defaultDuration,
        rpe: defaultRpe,
      });
      submittedRef.current = false;
      setShowDraftBanner(false);
      setDate(next.date);
      setDurationInput(next.durationInput);
      setRpe(next.rpe);
      setSessionTypes(next.sessionTypes);
      setTopicIds(next.topicIds);
      setTechniqueIds(next.techniqueIds);
      setNotes(next.notes);
      setNextFocus('');
      setSparringRoundsInput(next.sparringRoundsInput);
      setRoundDurationInput(next.roundDurationInput);
      setRoundsExpanded(
        next.sessionTypes.includes('sparring') || next.sparringRoundsInput.trim() !== ''
      );
      setTechniquesExpanded(next.techniqueIds.length > 0);
      setNotesExpanded(next.notes.trim() !== '');
    } else {
      const draft = loadDraftSession(defaultDuration, defaultRpe);
      const meaningful = isMeaningfulDraft(draft, defaultDuration, defaultRpe);
      const next: QuickLogFormState = meaningful && draft
        ? {
            ...draft,
            topicIds: draft.topicIds.filter((id) => topicMap.has(id)),
            techniqueIds: draft.techniqueIds.filter((id) => techMap.has(id)),
          }
        : {
            date: todayStr,
            durationInput: String(defaultDuration),
            rpe: defaultRpe,
            sessionTypes: ['technique', 'drill'],
            topicIds: [],
            techniqueIds: [],
            notes: '',
            nextFocus: '',
            sparringRoundsInput: '',
            roundDurationInput: '',
          };
      submittedRef.current = false;
      setShowDraftBanner(meaningful);
      setDate(next.date);
      setDurationInput(next.durationInput);
      setRpe(next.rpe);
      setSessionTypes(next.sessionTypes);
      setTopicIds(next.topicIds);
      setTechniqueIds(next.techniqueIds);
      setNotes(next.notes);
      setNextFocus(next.nextFocus);
      setSparringRoundsInput(next.sparringRoundsInput);
      setRoundDurationInput(next.roundDurationInput);
      setRoundsExpanded(
        next.sessionTypes.includes('sparring') || next.sparringRoundsInput.trim() !== ''
      );
      setTechniquesExpanded(next.techniqueIds.length > 0);
      setNotesExpanded(next.notes.trim() !== '' || next.nextFocus.trim() !== '');
    }
  }, [editingSession, preselect, todayStr, defaultDuration, defaultRpe, topicMap, techMap]);

  useEffect(() => {
    if (sessionTypes.includes('sparring')) {
      setRoundsExpanded(true);
    }
  }, [sessionTypes]);

  useEffect(() => {
    if (techniqueIds.length > 0) {
      setTechniquesExpanded(true);
    }
  }, [techniqueIds.length]);

  useEffect(() => {
    if (notes.trim() !== '' || nextFocus.trim() !== '') {
      setNotesExpanded(true);
    }
  }, [notes, nextFocus]);

  const draftTimerRef = useRef<number | null>(null);
  const pendingDraftRef = useRef<StoredDraft | null>(null);

  const flushPendingDraft = useCallback(() => {
    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
      draftTimerRef.current = null;
    }
    if (pendingDraftRef.current && !submittedRef.current) {
      const payload = pendingDraftRef.current;
      pendingDraftRef.current = null;
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  useEffect(() => {
    if (editingSession || preselect || submittedRef.current) {
      pendingDraftRef.current = null;
      return;
    }
    const nextDraft: StoredDraft = {
      date,
      durationInput,
      rpe,
      sessionTypes,
      topicIds,
      techniqueIds,
      notes,
      nextFocus,
      sparringRoundsInput,
      roundDurationInput,
      updatedAt: Date.now(),
    };
    if (!isMeaningfulDraft(nextDraft, defaultDuration, defaultRpe)) {
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
        draftTimerRef.current = null;
      }
      pendingDraftRef.current = null;
      try {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
      return;
    }
    pendingDraftRef.current = nextDraft;
    if (draftTimerRef.current !== null) {
      window.clearTimeout(draftTimerRef.current);
    }
    draftTimerRef.current = window.setTimeout(flushPendingDraft, 250);
  }, [
    editingSession,
    preselect,
    defaultDuration,
    defaultRpe,
    date,
    durationInput,
    rpe,
    sessionTypes,
    topicIds,
    techniqueIds,
    notes,
    nextFocus,
    sparringRoundsInput,
    roundDurationInput,
    flushPendingDraft,
  ]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingDraft();
      }
    };
    window.addEventListener('pagehide', flushPendingDraft);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPendingDraft);
      document.removeEventListener('visibilitychange', handleVisibility);
      flushPendingDraft();
    };
  }, [flushPendingDraft]);

  useEffect(() => {
    if (editingSession) return;
    setTopicIds((prev) => {
      const next = prev.filter((id) => topicMap.has(id));
      return next.length === prev.length ? prev : next;
    });
    setTechniqueIds((prev) => {
      const next = prev.filter((id) => techMap.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [editingSession, topicMap, techMap]);

  useEffect(() => {
    if (topicIds.length > 0 || techniqueIds.length > 0) {
      setTopicError(false);
    }
  }, [topicIds.length, techniqueIds.length]);

  // Hide bottom nav on mobile when soft keyboard is active inside text inputs
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isTextControl = (el: EventTarget | null) =>
      el instanceof HTMLTextAreaElement ||
      (el instanceof HTMLInputElement &&
        el.type !== 'checkbox' &&
        el.type !== 'radio' &&
        el.type !== 'button');

    const updateKeyboardState = () => {
      const activeIsText = isTextControl(document.activeElement);
      const vv = window.visualViewport;
      const shrunk = vv ? vv.height < window.innerHeight * 0.78 : false;
      document.body.classList.toggle('keyboard-open', activeIsText && (shrunk || window.innerWidth < 768));
    };

    let focusOutTimer: number | null = null;
    const handleFocusOut = () => {
      if (focusOutTimer !== null) window.clearTimeout(focusOutTimer);
      focusOutTimer = window.setTimeout(() => {
        focusOutTimer = null;
        if (!isTextControl(document.activeElement)) {
          document.body.classList.remove('keyboard-open');
        }
      }, 60);
    };

    document.addEventListener('focusin', updateKeyboardState);
    document.addEventListener('focusout', handleFocusOut);
    window.visualViewport?.addEventListener('resize', updateKeyboardState);

    return () => {
      if (focusOutTimer !== null) window.clearTimeout(focusOutTimer);
      document.body.classList.remove('keyboard-open');
      document.removeEventListener('focusin', updateKeyboardState);
      document.removeEventListener('focusout', handleFocusOut);
      window.visualViewport?.removeEventListener('resize', updateKeyboardState);
    };
  }, []);

  const parsedDuration = useMemo(() => {
    const num = Number(durationInput);
    if (!Number.isFinite(num) || num <= 0) return defaultDuration;
    return Math.min(480, Math.max(5, Math.round(num)));
  }, [durationInput, defaultDuration]);

  const isEditDirty = useMemo(() => {
    if (!editingSession) return false;
    return (
      date !== editingSession.date ||
      parsedDuration !== editingSession.durationMinutes ||
      rpe !== editingSession.rpe ||
      !arraysMatch(sessionTypes, editingSession.sessionTypes) ||
      !arraysMatch(topicIds, editingSession.topicIds) ||
      !arraysMatch(techniqueIds, editingSession.techniqueIds) ||
      notes.trim() !== editingSession.notes ||
      nextFocus.trim() !== (editingSession.nextFocus ?? '') ||
      sparringRoundsInput !==
        (editingSession.sparringRounds !== undefined ? String(editingSession.sparringRounds) : '') ||
      roundDurationInput !==
        (editingSession.roundDurationMinutes !== undefined
          ? String(editingSession.roundDurationMinutes)
          : '')
    );
  }, [
    editingSession,
    date,
    parsedDuration,
    rpe,
    sessionTypes,
    topicIds,
    techniqueIds,
    notes,
    nextFocus,
    sparringRoundsInput,
    roundDurationInput,
  ]);

  const toggleSessionType = useCallback((type: SessionType) => {
    setSessionTypes((prev) =>
      prev.includes(type) ? (prev.length > 1 ? prev.filter((t) => t !== type) : prev) : [...prev, type]
    );
  }, []);

  const toggleTopic = useCallback((id: string) => {
    setTopicIds((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  }, []);

  const toggleTechnique = useCallback(
    (techId: string, techTopicId: string) => {
      const adding = !techniqueIds.includes(techId);
      setTechniqueIds((prev) =>
        adding ? (prev.includes(techId) ? prev : [...prev, techId]) : prev.filter((id) => id !== techId)
      );
      if (adding) {
        setTopicIds((tPrev) => (tPrev.includes(techTopicId) ? tPrev : [...tPrev, techTopicId]));
      }
    },
    [techniqueIds]
  );

  const applyTemplate = (tpl: TrainingTemplate) => {
    const validTopicIds = tpl.topicIds.filter((id) => topicMap.has(id));
    const validTechIds = (tpl.techniqueIds ?? []).filter((id) => techMap.has(id));
    setDurationInput(String(tpl.durationMinutes));
    setDurationClampedNote(null);
    setRpe(tpl.rpe);
    setSessionTypes(tpl.sessionTypes.length > 0 ? tpl.sessionTypes : ['technique']);
    setTopicIds(validTopicIds);
    setTechniqueIds(validTechIds);
    setSparringRoundsInput(tpl.sparringRounds !== undefined ? String(tpl.sparringRounds) : '');
    setRoundDurationInput(
      tpl.roundDurationMinutes !== undefined ? String(tpl.roundDurationMinutes) : ''
    );
    setRoundsExpanded(
      tpl.sessionTypes.includes('sparring') || tpl.sparringRounds !== undefined
    );
    if (validTechIds.length > 0) setTechniquesExpanded(true);
    showToast(`Pohja "${tpl.name}" ladattu.`, 'info');
  };

  const handleCopyPrevious = () => {
    const latest = [...data.sessions]
      .filter(isMmaSession)
      .sort((a, b) =>
        b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)
      )[0];
    if (!latest) return;
    const nextTechIds = latest.techniqueIds.filter((id) => techMap.has(id));
    const filteredTypes = latest.sessionTypes.filter((st) => st !== 'gym');
    setDurationInput(String(latest.durationMinutes));
    setDurationClampedNote(null);
    setRpe(latest.rpe);
    setSessionTypes(filteredTypes.length > 0 ? filteredTypes : ['technique']);
    setTopicIds(latest.topicIds.filter((id) => topicMap.has(id)));
    setTechniqueIds(nextTechIds);
    setSparringRoundsInput(
      latest.sparringRounds !== undefined ? String(latest.sparringRounds) : ''
    );
    setRoundDurationInput(
      latest.roundDurationMinutes !== undefined ? String(latest.roundDurationMinutes) : ''
    );
    setRoundsExpanded(
      filteredTypes.includes('sparring') || latest.sparringRounds !== undefined
    );
    if (nextTechIds.length > 0) setTechniquesExpanded(true);
    showToast('Edellisen treenin tiedot kopioitu.', 'info');
  };

  const handleSaveTemplate = () => {
    const trimmed = templateName.trim();
    if (!trimmed) return;
    const roundsNum = Number(sparringRoundsInput);
    const roundDurNum = Number(roundDurationInput);

    saveTemplate({
      name: trimmed,
      durationMinutes: parsedDuration,
      rpe,
      sessionTypes: [...sessionTypes],
      topicIds: [...topicIds],
      ...(techniqueIds.length > 0 ? { techniqueIds: [...techniqueIds] } : {}),
      ...(Number.isFinite(roundsNum) && roundsNum >= 1
        ? { sparringRounds: Math.min(100, Math.round(roundsNum)) }
        : {}),
      ...(Number.isFinite(roundDurNum) && roundDurNum >= 0.5
        ? { roundDurationMinutes: Math.min(60, Math.round(roundDurNum * 10) / 10) }
        : {}),
    });

    setTemplateName('');
    setShowSaveTemplate(false);
  };

  const handleResetForm = () => {
    const snapshot: QuickLogFormState = {
      date,
      durationInput,
      rpe,
      sessionTypes: [...sessionTypes],
      topicIds: [...topicIds],
      techniqueIds: [...techniqueIds],
      notes,
      nextFocus,
      sparringRoundsInput,
      roundDurationInput,
    };
    const wasMeaningful = isMeaningfulDraft(snapshot, defaultDuration, defaultRpe);

    clearDraftSession();
    setShowDraftBanner(false);
    setTopicError(false);
    setDurationClampedNote(null);
    setDate(todayStr);
    setDurationInput(String(defaultDuration));
    setRpe(defaultRpe);
    setSessionTypes(['technique', 'drill']);
    setTopicIds([]);
    setTechniqueIds([]);
    setNotes('');
    setNextFocus('');
    setSparringRoundsInput('');
    setRoundDurationInput('');
    setRoundsExpanded(false);
    setTechniquesExpanded(false);
    setNotesExpanded(false);

    if (wasMeaningful) {
      showToast('Lomake tyhjennetty.', 'info', {
        label: 'Kumoa',
        onAction: () => {
          try {
            const restoredDraft: StoredDraft = {
              ...snapshot,
              updatedAt: Date.now(),
            };
            window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(restoredDraft));
          } catch {
            // Ignore storage errors
          }
          setDate(snapshot.date);
          setDurationInput(snapshot.durationInput);
          setRpe(snapshot.rpe);
          setSessionTypes(snapshot.sessionTypes);
          setTopicIds(snapshot.topicIds);
          setTechniqueIds(snapshot.techniqueIds);
          setNotes(snapshot.notes);
          setNextFocus(snapshot.nextFocus);
          setSparringRoundsInput(snapshot.sparringRoundsInput);
          setRoundDurationInput(snapshot.roundDurationInput);
          setRoundsExpanded(
            snapshot.sessionTypes.includes('sparring') ||
              snapshot.sparringRoundsInput.trim() !== ''
          );
          setTechniquesExpanded(snapshot.techniqueIds.length > 0);
          setNotesExpanded(snapshot.notes.trim() !== '' || snapshot.nextFocus.trim() !== '');
          dismissToast();
        },
      });
    } else {
      showToast('Lomake tyhjennetty.', 'info');
    }
  };

  const appendNotePrompt = (prefix: string) => {
    setNotesExpanded(true);
    let nextValue = '';
    setNotes((prev) => {
      const trimmedEnd = prev.trimEnd();
      nextValue = trimmedEnd ? `${trimmedEnd}\n${prefix} ` : `${prefix} `;
      return nextValue;
    });
    requestAnimationFrame(() => {
      const el = notesTextareaRef.current;
      if (el) {
        el.focus();
        const len = el.value.length || nextValue.length;
        el.setSelectionRange(len, len);
      }
    });
  };

  const handleCreateTopic = (name: string, color: string, category: TopicCategory) => {
    const existing = data.topics.find((t) => t.name.trim().toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!topicIds.includes(existing.id)) {
        setTopicIds((prev) => [...prev, existing.id]);
      }
      showToast(`Aihealue "${existing.name}" oli jo olemassa ja valittiin.`, 'info');
      return;
    }
    const created = addTopic(name, color, category);
    setTopicIds((prev) => [...prev, created.id]);
  };

  const handleCreateTechnique = (name: string, targetTopicId: string) => {
    const existing = data.techniques.find(
      (t) => t.topicId === targetTopicId && t.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      if (!techniqueIds.includes(existing.id)) {
        setTechniqueIds((prev) => [...prev, existing.id]);
      }
      if (!topicIds.includes(existing.topicId)) {
        setTopicIds((prev) => [...prev, existing.topicId]);
      }
      showToast(`Tekniikka "${existing.name}" oli jo olemassa ja valittiin.`, 'info');
      return;
    }
    const created = addTechnique(name, targetTopicId, 'learning', '');
    setTechniqueIds((prev) => [...prev, created.id]);
    if (!topicIds.includes(targetTopicId)) {
      setTopicIds((prev) => [...prev, targetTopicId]);
    }
  };

  const handleDurationBlur = () => {
    const rawNum = Number(durationInput);
    const corrected = String(parsedDuration);
    if (durationInput.trim() !== corrected || !Number.isFinite(rawNum) || rawNum < 5 || rawNum > 480) {
      setDurationClampedNote('Kesto rajattiin välille 5–480 min.');
    } else {
      setDurationClampedNote(null);
    }
    setDurationInput(corrected);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittedRef.current) return;
    const validTopicIds = topicIds.filter((id) => topicMap.has(id));
    const validTechniqueIds = techniqueIds.filter((id) => techMap.has(id));
    if (validTopicIds.length === 0 && validTechniqueIds.length === 0) {
      setTopicIds(validTopicIds);
      setTechniqueIds(validTechniqueIds);
      setTopicError(true);
      if (
        topicsSectionRef.current &&
        typeof topicsSectionRef.current.scrollIntoView === 'function' &&
        !/jsdom/i.test(navigator.userAgent ?? '')
      ) {
        topicsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      firstTopicRef.current?.focus();
      return;
    }

    const rawRounds = Number(sparringRoundsInput);
    const sparringRounds =
      sparringRoundsInput.trim() !== '' && Number.isFinite(rawRounds) && rawRounds >= 1
        ? Math.min(100, Math.round(rawRounds))
        : undefined;

    const rawRoundDur = Number(roundDurationInput);
    const roundDurationMinutes =
      sparringRounds !== undefined &&
      roundDurationInput.trim() !== '' &&
      Number.isFinite(rawRoundDur) &&
      rawRoundDur >= 0.5
        ? Math.min(60, Math.round(rawRoundDur * 10) / 10)
        : undefined;

    const payload = {
      date,
      durationMinutes: parsedDuration,
      rpe,
      sessionTypes,
      topicIds: validTopicIds,
      techniqueIds: validTechniqueIds,
      notes: notes.trim(),
      ...(nextFocus.trim() ? { nextFocus: nextFocus.trim() } : {}),
      sparringRounds,
      roundDurationMinutes,
    };

    submittedRef.current = true;
    if (editingSession) {
      updateSession(editingSession.id, payload);
    } else {
      addSession(payload);
      if (!preselect) {
        clearDraftSession();
      }
    }
    triggerHaptic('success');
    onFinish();
  };

  const handleCancelClick = () => {
    if (editingSession && isEditDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    (onCancel ?? onFinish)();
  };

  useEffect(() => {
    if (!beforeCloseRef) return;
    beforeCloseRef.current = () => {
      if (editingSession && isEditDirty) {
        setConfirmDiscardOpen(true);
        return false;
      }
      return true;
    };
    return () => {
      beforeCloseRef.current = null;
    };
  }, [beforeCloseRef, editingSession, isEditDirty]);

  const rpeInfo = RPE_LABELS[rpe] ?? RPE_LABELS[7];
  const sessionLoad = parsedDuration * rpe;
  const activeFocus = useMemo(
    () => (editingSession ? null : getActiveFocusNote(data.sessions, preferences)),
    [editingSession, data.sessions, preferences]
  );
  const selectedTechNamesPreview = useMemo(
    () =>
      techniqueIds
        .slice(0, 2)
        .map((id) => techMap.get(id)?.name)
        .filter((name): name is string => Boolean(name)),
    [techniqueIds, techMap]
  );
  const hasNotesOrFocus = notes.trim() !== '' || nextFocus.trim() !== '';

  return (
    <div className="quicklog-sheet-root">
      <div className="quicklog-sheet-header">
        <div className="sheet-drag-handle" aria-hidden="true" />
        <div className="quicklog-sheet-header-row">
          <h2 className="quicklog-sheet-title">
            {editingSession ? 'Muokkaa treeniä' : 'Kirjaa treeni'}
          </h2>
          <div className="inline-row">
            {!editingSession && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetForm}>
                <RotateCcw size={14} />
                Tyhjennä
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost modal-close-btn"
              aria-label="Sulje kirjaus"
              onClick={handleCancelClick}
            >
              <X size={18} />
            </button>
          </div>
        </div>
      </div>

      <div ref={sheetBodyRef} className="quicklog-sheet-body">
        <div ref={sheetContentRef} className="elastic-scroll-inner">
        {!editingSession && !preselect && showDraftBanner && (
          <div className="draft-restored-bar" role="status">
            <span>Keskeneräinen luonnos palautettu.</span>
            <div className="inline-row">
              {date !== todayStr && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setDate(todayStr)}
                >
                  Vaihda tähän päivään
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetForm}>
                Aloita tyhjästä
              </button>
            </div>
          </div>
        )}

        {!editingSession && (
          <TemplateBar
            templates={preferences.templates}
            hasSessions={data.sessions.some(isMmaSession)}
            onApplyTemplate={applyTemplate}
            onDeleteTemplate={deleteTemplate}
            onCopyPrevious={handleCopyPrevious}
          />
        )}

        {!editingSession && activeFocus && (
          <div className="active-focus-reminder" role="region" aria-label="Tämän treenin focus">
            <div className="active-focus-reminder-text">
              <Target size={15} strokeWidth={1.6} className="active-focus-reminder-icon timer-focus-icon" />
              <div>
                <div className="active-focus-reminder-label">
                  Tämän treenin focus
                  {activeFocus.date
                    ? ` (${parseISODate(activeFocus.date).toLocaleDateString('fi-FI')})`
                    : ''}
                </div>
                <div className="active-focus-reminder-body">{activeFocus.text}</div>
              </div>
            </div>
            <div className="active-focus-reminder-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => appendNotePrompt(`Onnistui (${activeFocus.text}):`)}
              >
                + Onnistui
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setNotesExpanded(true);
                  setNextFocus(activeFocus.text);
                  showToast('Focus kopioitu seuraavaan treeniin.', 'info');
                }}
              >
                + Jatkoon
              </button>
            </div>
          </div>
        )}

        <form id="quicklog-form" onSubmit={handleSubmit} className="quicklog-form-stack">
        {/* Required field first: Topics */}
        <TopicPickerSection
          topics={data.topics}
          selectedTopicIds={topicIds}
          topicError={topicError}
          sectionRef={topicsSectionRef}
          firstTopicRef={firstTopicRef}
          onToggleTopic={toggleTopic}
          onCreateTopic={handleCreateTopic}
        />

        {/* Date & Duration */}
        <div className="cards-grid-2 quicklog-datetime-grid">
          <div className="quicklog-field-col">
            <label className="field-label" htmlFor="session-date">
              Päivämäärä
            </label>
            <div className="quicklog-input-pills-row">
              <input
                id="session-date"
                type="date"
                className="input quicklog-date-input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault();
                }}
                required
              />
              <div className="quicklog-preset-pills">
                <button
                  type="button"
                  aria-pressed={date === todayStr}
                  className={`pill-btn pill-btn-compact ${date === todayStr ? 'active' : ''}`}
                  onClick={() => setDate(todayStr)}
                >
                  Tänään
                </button>
                <button
                  type="button"
                  aria-pressed={date === yesterdayStr}
                  className={`pill-btn pill-btn-compact ${date === yesterdayStr ? 'active' : ''}`}
                  onClick={() => setDate(yesterdayStr)}
                >
                  Eilen
                </button>
              </div>
            </div>
          </div>

          <div className="quicklog-field-col">
            <label className="field-label" htmlFor="session-duration">
              Kesto (minuuttia)
            </label>
            <div className="quicklog-input-pills-row">
              <input
                id="session-duration"
                type="number"
                inputMode="numeric"
                min={5}
                max={480}
                className="input tabular-nums duration-input"
                value={durationInput}
                onChange={(e) => {
                  setDurationInput(e.target.value);
                  if (durationClampedNote) setDurationClampedNote(null);
                }}
                onBlur={handleDurationBlur}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault();
                }}
              />
              <div className="quicklog-preset-pills quicklog-duration-pills">
                {DURATION_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    aria-pressed={durationInput === String(mins)}
                    className={`pill-btn pill-btn-compact ${durationInput === String(mins) ? 'active' : ''}`}
                    onClick={() => {
                      setDurationInput(String(mins));
                      setDurationClampedNote(null);
                    }}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>
            {durationClampedNote && (
              <p className="muted-note mt-xs" role="status">
                {durationClampedNote}
              </p>
            )}
          </div>
        </div>

        {/* Session Types */}
        <fieldset className="fieldset-reset">
          <legend className="field-label">Treenityyppi</legend>
          <div className="pill-group">
            {SESSION_TYPES.map((type) => {
              const selected = sessionTypes.includes(type);
              const color = SESSION_TYPE_COLORS[type];
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={selected}
                  className={`pill-btn pill-btn-type ${selected ? 'active' : ''}`}
                  style={{ '--pill-color': color } as React.CSSProperties}
                  onClick={() => toggleSessionType(type)}
                >
                  <span className="color-dot" style={{ backgroundColor: color }} />
                  {SESSION_TYPE_LABELS[type]}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* RPE 1–10 Touch Buttons */}
        <fieldset className="fieldset-reset">
          <div className="section-head">
            <legend className="field-label field-label-inline">Rasitus (RPE 1–10)</legend>
            <span className="rpe-readout tabular-nums" style={{ color: rpeInfo.color }}>
              {rpe}/10 &middot; {rpeInfo.label}
            </span>
          </div>
          <div className="rpe-grid" role="group" aria-label="Rasitus RPE 1–10">
            {RPE_VALUES.map((val) => {
              const info = RPE_LABELS[val];
              const isSelected = rpe === val;
              return (
                <button
                  key={val}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`RPE ${val}: ${info.label}`}
                  className={`rpe-btn ${isSelected ? 'active' : ''}`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: info.color,
                          borderColor: info.color,
                          color: info.textColor,
                        }
                      : undefined
                  }
                  onClick={() => setRpe(val)}
                >
                  {val}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Optional Collapsible Sections */}
        <div className="quicklog-optional-stack">
          {/* Sparring Rounds (collapsed unless sparring or entered) */}
          <RoundsSection
            expanded={roundsExpanded}
            sparringRoundsInput={sparringRoundsInput}
            roundDurationInput={roundDurationInput}
            parsedDuration={parsedDuration}
            onExpand={() => setRoundsExpanded(true)}
            onChangeRounds={setSparringRoundsInput}
            onChangeRoundDuration={setRoundDurationInput}
            onClear={() => {
              setSparringRoundsInput('');
              setRoundDurationInput('');
            }}
          />

          {/* Techniques Disclosure */}
          <div className="quicklog-disclosure">
            <button
              type="button"
              className="quicklog-disclosure-trigger"
              aria-expanded={techniquesExpanded}
              onClick={() => setTechniquesExpanded((v) => !v)}
            >
              <span className="quicklog-disclosure-title-wrap">
                <span className="quicklog-disclosure-title">Tekniikat</span>
                {techniqueIds.length > 0 && (
                  <span className="badge badge-info tabular-nums">{techniqueIds.length}</span>
                )}
                {!techniquesExpanded && selectedTechNamesPreview.length > 0 && (
                  <span className="quicklog-disclosure-preview">
                    {selectedTechNamesPreview.join(', ')}
                    {techniqueIds.length > 2 ? ` +${techniqueIds.length - 2}` : ''}
                  </span>
                )}
              </span>
              <ChevronDown
                size={16}
                className={`quicklog-disclosure-chevron ${techniquesExpanded ? 'open' : ''}`}
              />
            </button>

            {techniquesExpanded && (
              <div className="quicklog-disclosure-panel">
                <TechniquePickerSection
                  techniques={data.techniques}
                  topics={data.topics}
                  sessions={data.sessions}
                  topicIds={topicIds}
                  techniqueIds={techniqueIds}
                  topicMap={topicMap}
                  techMap={techMap}
                  onToggleTechnique={toggleTechnique}
                  onCreateTechnique={handleCreateTechnique}
                />
              </div>
            )}
          </div>

          {/* Notes & Next Focus Disclosure */}
          <div className="quicklog-disclosure">
            <button
              type="button"
              className="quicklog-disclosure-trigger"
              aria-expanded={notesExpanded}
              onClick={() => setNotesExpanded((v) => !v)}
            >
              <span className="quicklog-disclosure-title-wrap">
                <span className="quicklog-disclosure-title">Muistiinpanot &amp; Seuraava focus</span>
                {hasNotesOrFocus && (
                  <span className="badge badge-info">
                    {nextFocus.trim() ? 'Focus' : 'Täytetty'}
                  </span>
                )}
              </span>
              <ChevronDown
                size={16}
                className={`quicklog-disclosure-chevron ${notesExpanded ? 'open' : ''}`}
              />
            </button>

            {notesExpanded && (
              <div className="quicklog-disclosure-panel form-stack form-stack-compact">
                <div>
                  <div className="notes-prompt-header">
                    <label className="field-label field-label-inline" htmlFor="session-notes">
                      Muistiinpanot &amp; huomiot
                    </label>
                    <div className="notes-prompt-row">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => appendNotePrompt('Onnistui:')}
                      >
                        + Onnistui:
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => appendNotePrompt('Kehitettävää:')}
                      >
                        + Kehitettävää:
                      </button>
                    </div>
                  </div>
                  <textarea
                    ref={notesTextareaRef}
                    id="session-notes"
                    className="textarea"
                    placeholder="Mikä toimi sparrissa? Mitä täytyy hioa seuraavaksi?"
                    maxLength={10000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="session-next-focus">
                    Seuraavan treenin focus (valinnainen)
                  </label>
                  <input
                    id="session-next-focus"
                    type="text"
                    maxLength={280}
                    enterKeyHint="done"
                    className="input"
                    placeholder="Esim. Pidä kädet ylhäällä irtautuessa, hio single-legin päättämistä..."
                    value={nextFocus}
                    onChange={(e) => setNextFocus(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.preventDefault();
                    }}
                  />
                </div>

                {!editingSession && (
                  <div className="save-template-footer">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-expanded={showSaveTemplate}
                      onClick={() => setShowSaveTemplate((v) => !v)}
                    >
                      <BookmarkPlus size={14} />
                      Tallenna nämä valinnat pohjaksi
                    </button>

                    {showSaveTemplate && (
                      <div className="inline-row mt-xs">
                        <input
                          type="text"
                          className="input flex-1-wide min-w-0"
                          aria-label="Uuden treenipohjan nimi"
                          placeholder="Pohjan nimi, esim. Tiistain sparri..."
                          value={templateName}
                          onChange={(e) => setTemplateName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSaveTemplate();
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={handleSaveTemplate}
                        >
                          Tallenna pohja
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        </form>
        </div>
      </div>

      <div className="quicklog-sheet-footer">
        <StickySaveBar
          formId="quicklog-form"
          parsedDuration={parsedDuration}
          rpe={rpe}
          sessionLoad={sessionLoad}
          topicCount={topicIds.length}
          techniqueCount={techniqueIds.length}
          isEditing={Boolean(editingSession)}
        />
      </div>

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Hylätäänkö tallentamattomat muutokset?"
        description="Olet muokannut treenin tietoja. Jos peruutat ilman tallennusta, muutokset menetetään."
        confirmLabel="Hylkää muutokset"
        cancelLabel="Jatka muokkaamista"
        confirmVariant="danger"
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          (onCancel ?? onFinish)();
        }}
        onCancel={() => setConfirmDiscardOpen(false)}
      />
    </div>
  );
};
export default QuickLogView;
