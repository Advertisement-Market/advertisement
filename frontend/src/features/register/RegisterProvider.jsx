import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RegisterContext } from './RegisterContext';

function scrollTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Holds all wizard state for a multi-step registration form: field values,
 * multi-select selections, current/max step, toast, and submission.
 *
 * @param {object} props
 * @param {number} [props.totalSteps=7]
 * @param {(step: number, ctx: { data: object, selections: object, showToast: Function }) => boolean} props.validate
 * @param {(ctx: { data: object, selections: object, showToast: Function }) => boolean} [props.validateSubmit]
 */
export function RegisterProvider({
  totalSteps = 7,
  initialStep = 1,
  validate,
  validateSubmit,
  onSubmit,
  initialData,
  initialSelections,
  children,
}) {
  const [data, setData] = useState(initialData ?? {});
  const [selections, setSelections] = useState(initialSelections ?? {});
  const [currentStep, setCurrentStep] = useState(initialStep ?? 1);
  const [maxStepReached, setMaxStepReached] = useState(initialStep ?? 1);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [revealErrors, setRevealErrors] = useState(false);
  const [badInputs, setBadInputs] = useState({});

  const setBadInput = useCallback((key, message) => {
    setBadInputs((prev) => {
      const nextVal = message || false;
      if (!nextVal) {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      if (prev[key] === nextVal) return prev;
      return { ...prev, [key]: nextVal };
    });
  }, []);

  const [toast, setToast] = useState({ message: '', type: '', show: false });
  const toastTimer = useRef(null);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const showToast = useCallback((message, type = '') => {
    setToast({ message, type, show: true });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast((t) => ({ ...t, show: false })), 3200);
  }, []);

  const field = useCallback((name) => data[name] ?? '', [data]);
  const setField = useCallback(
    (name, value) =>
      setData((d) => ({
        ...d,
        [name]: typeof value === 'function' ? value(d[name]) : value,
      })),
    [],
  );

  const mergeData = useCallback(
    (patch) =>
      setData((d) => ({
        ...d,
        ...patch,
      })),
    [],
  );

  const replaceData = useCallback((nextData) => setData(nextData ?? {}), []);
  const replaceSelections = useCallback(
    (nextSelections) => setSelections(nextSelections ?? {}),
    [],
  );

  const selection = useCallback((group) => selections[group] ?? [], [selections]);
  const isSelected = useCallback(
    (group, value) => (selections[group] ?? []).includes(value),
    [selections],
  );
  const toggleSelection = useCallback((group, value) => {
    setSelections((s) => {
      const arr = s[group] ?? [];
      return {
        ...s,
        [group]: arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value],
      };
    });
  }, []);

  const runValidate = useCallback(
    (step) => {
      if (validate && !validate(step, { data, selections, showToast, badInputs })) {
        return false;
      }
      const activeBadMsg = Object.values(badInputs).find(Boolean);
      if (activeBadMsg) {
        showToast(
          typeof activeBadMsg === 'string'
            ? activeBadMsg
            : 'Please fix invalid numeric values before continuing.',
          'error',
        );
        return false;
      }
      return true;
    },
    [validate, data, selections, showToast, badInputs],
  );

  const goToStep = useCallback(
    (n) => {
      if (n === currentStep) return;
      if (n < currentStep) {
        setRevealErrors(false);
        setCurrentStep(n);
        scrollTop();
        return;
      }
      if (!runValidate(currentStep)) {
        setRevealErrors(true);
        return;
      }
      const newMax = Math.max(maxStepReached, currentStep);
      if (n > newMax + 1) {
        showToast('Please complete the current step first.', 'error');
        return;
      }
      setRevealErrors(false);
      setMaxStepReached(Math.max(newMax, n));
      setCurrentStep(n);
      scrollTop();
    },
    [currentStep, maxStepReached, runValidate, showToast],
  );

  const nextStep = useCallback(() => {
    if (!runValidate(currentStep)) {
      setRevealErrors(true);
      return;
    }
    if (currentStep >= totalSteps) return;
    const n = currentStep + 1;
    setRevealErrors(false);
    setMaxStepReached((m) => Math.max(m, n));
    setCurrentStep(n);
    scrollTop();
  }, [currentStep, totalSteps, runValidate]);

  const prevStep = useCallback(() => {
    setRevealErrors(false);
    setCurrentStep((cur) => Math.max(1, cur - 1));
    scrollTop();
  }, []);

  const submit = useCallback(
    async (options) => {
      if (submittingRef.current) return;
      const submitOptions =
        options && typeof options === 'object' && !('nativeEvent' in options) ? options : {};
      const ok = validateSubmit
        ? validateSubmit({ data, selections, showToast, options: submitOptions, badInputs })
        : true;
      const activeBadMsg = ok ? Object.values(badInputs).find(Boolean) : null;
      if (!ok || activeBadMsg) {
        if (ok && activeBadMsg) {
          showToast(
            typeof activeBadMsg === 'string'
              ? activeBadMsg
              : 'Please fix invalid numeric values before continuing.',
            'error',
          );
        }
        setRevealErrors(true);
        return;
      }
      if (!onSubmit) {
        setSubmitted(true);
        scrollTop();
        return;
      }
      submittingRef.current = true;
      setSubmitting(true);
      try {
        const result = await onSubmit({ data, selections, showToast, options: submitOptions });
        if (result === false) {
          return;
        }
        setSubmitted(true);
        scrollTop();
      } catch (err) {
        if (err?.isSessionExpired || err?.code === 'SESSION_EXPIRED') {
          return;
        }
        showToast(err?.message || 'Registration failed. Please try again.', 'error');
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [validateSubmit, onSubmit, data, selections, showToast, badInputs],
  );

  useEffect(() => {
    if (!submitting) return;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [submitting]);

  const value = useMemo(
    () => ({
      data,
      selections,
      currentStep,
      maxStepReached,
      totalSteps,
      submitted,
      submitting,
      toast,
      revealErrors,
      badInputs,
      setBadInput,
      field,
      setField,
      mergeData,
      replaceData,
      replaceSelections,
      selection,
      isSelected,
      toggleSelection,
      goToStep,
      nextStep,
      prevStep,
      submit,
      showToast,
    }),
    [
      data,
      selections,
      currentStep,
      maxStepReached,
      totalSteps,
      submitted,
      submitting,
      toast,
      revealErrors,
      badInputs,
      setBadInput,
      field,
      setField,
      mergeData,
      replaceData,
      replaceSelections,
      selection,
      isSelected,
      toggleSelection,
      goToStep,
      nextStep,
      prevStep,
      submit,
      showToast,
    ],
  );

  return <RegisterContext.Provider value={value}>{children}</RegisterContext.Provider>;
}
