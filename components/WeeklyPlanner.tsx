import React, { useEffect, useMemo, useState } from 'react';
import PlannerPicker from './PlannerPicker';
import { createPortal } from 'react-dom';
import { ArrowRightLeft, CalendarDays, Check, GripVertical, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { DEFAULT_RECIPE_IMAGE, getRecipeImageSource, Recipe, WeeklyPlan } from '../types';
import { useLanguage } from '../i18n';
import { collectPlannerIngredients, preparePlannerIngredientsForBring } from '../services/bringService';

interface WeeklyPlannerProps {
  recipes: Recipe[];
  plan: WeeklyPlan;
  dayOrder: string[];
  householdSize: number;
  onClearPlan: () => Promise<boolean>;
  onUpdatePlan: (day: string, recipeIds: string[]) => void;
  onMoveRecipe: (fromDay: string, toDay: string, recipeId: string) => Promise<void>;
  onOpenRecipe: (recipeId: string) => void;
}

interface DragPayload {
  recipeId: string;
  fromDay: string;
}

const BRING_LINK_REFRESH_MS = 8 * 60 * 1000;

interface PlannedMeal {
  key: string;
  day: string;
  recipe: Recipe;
}

const WeeklyPlanner: React.FC<WeeklyPlannerProps> = ({ recipes, plan, dayOrder, householdSize, onClearPlan, onUpdatePlan, onMoveRecipe, onOpenRecipe }) => {
  const { t, dayName } = useLanguage();
  const [clearState, setClearState] = useState<'closed' | 'confirm' | 'saving' | 'error'>('closed');
  const [query, setQuery] = useState('');
  const [activeDayForAdd, setActiveDayForAdd] = useState<string | null>(null);
  const [moveRecipe, setMoveRecipe] = useState<{ day: string; recipeId: string } | null>(null);
  const [dragTargetDay, setDragTargetDay] = useState<string | null>(null);
  const [bringStatus, setBringStatus] = useState<'idle' | 'preparing' | 'opened' | 'sign-in-required' | 'not-configured' | 'error'>('idle');
  const [bringLink, setBringLink] = useState<string | null>(null);
  const [bringLinkRevision, setBringLinkRevision] = useState(0);
  const [isBringPickerOpen, setIsBringPickerOpen] = useState(false);
  const [selectedMealKeys, setSelectedMealKeys] = useState<Set<string>>(() => new Set());

  const getRecipe = (id: string) => recipes.find(recipe => recipe.id === id);
  const plannedMeals = useMemo<PlannedMeal[]>(
    () => dayOrder.flatMap(day => (plan[day] || []).flatMap((recipeId, index) => {
      const recipe = recipes.find(candidate => candidate.id === recipeId);
      return recipe ? [{ key: `${day}:${index}:${recipeId}`, day, recipe }] : [];
    })),
    [recipes, plan, dayOrder],
  );
  const selectedPlan = useMemo<WeeklyPlan>(() => {
    const nextPlan: WeeklyPlan = {};
    plannedMeals.forEach(meal => {
      if (!selectedMealKeys.has(meal.key)) return;
      nextPlan[meal.day] = [...(nextPlan[meal.day] || []), meal.recipe.id];
    });
    return nextPlan;
  }, [plannedMeals, selectedMealKeys]);
  const selectedIngredients = useMemo(
    () => collectPlannerIngredients(recipes, selectedPlan, dayOrder, householdSize),
    [recipes, selectedPlan, dayOrder, householdSize],
  );
  const selectedIngredientsKey = useMemo(
    () => JSON.stringify(selectedIngredients),
    [selectedIngredients],
  );
  const plannerShoppingTitle = t('plannerShoppingTitle');

  useEffect(() => {
    let cancelled = false;
    let refreshTimer: number | undefined;
    if (!isBringPickerOpen || selectedIngredients.length === 0) {
      setBringLink(null);
      setBringStatus('idle');
      return () => { cancelled = true; };
    }

    setBringLink(null);
    setBringStatus('preparing');
    void preparePlannerIngredientsForBring(plannerShoppingTitle, selectedIngredients)
      .then(link => {
        if (cancelled) return;
        setBringLink(link);
        setBringStatus('idle');
        refreshTimer = window.setTimeout(
          () => setBringLinkRevision(revision => revision + 1),
          BRING_LINK_REFRESH_MS,
        );
      })
      .catch(error => {
        if (cancelled) return;
        console.error('Could not prepare Bring import', error);
        const message = error instanceof Error ? error.message : '';
        setBringStatus(
          message === 'bring/sign-in-required'
            ? 'sign-in-required'
            : message === 'bring/not-configured'
              ? 'not-configured'
              : 'error',
        );
      });

    return () => {
      cancelled = true;
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
    };
  }, [isBringPickerOpen, selectedIngredientsKey, plannerShoppingTitle, bringLinkRevision]);

  useEffect(() => {
    if (!moveRecipe && !isBringPickerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [moveRecipe, isBringPickerOpen]);

  const handleBringLinkClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (import.meta.env.DEV && window.__PIPLATE_BRING_TEST__) event.preventDefault();
    setBringStatus('opened');
    setIsBringPickerOpen(false);
    window.setTimeout(() => setBringStatus('idle'), 5000);
  };

  const openBringPicker = () => {
    setMoveRecipe(null);
    setSelectedMealKeys(new Set());
    setBringLink(null);
    setBringStatus('idle');
    setIsBringPickerOpen(true);
  };

  const toggleMealForBring = (key: string) => {
    setSelectedMealKeys(current => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const searchTerm = query.trim().toLowerCase();
  const matches = searchTerm ? recipes.filter(recipe => recipe.title.toLowerCase().includes(searchTerm)) : recipes;

  const openRecipePicker = (day: string) => {
    setMoveRecipe(null);
    setQuery('');
    setActiveDayForAdd(day);
  };

  const addRecipeToDay = (day: string, recipeId: string) => {
    const current = plan[day] || [];
    if (!current.includes(recipeId)) onUpdatePlan(day, [...current, recipeId]);
    setActiveDayForAdd(null);
  };

  const removeRecipeFromDay = (day: string, recipeId: string) => {
    onUpdatePlan(day, (plan[day] || []).filter(id => id !== recipeId));
  };

  const handleDragStart = (event: React.DragEvent<HTMLDivElement>, day: string, recipeId: string) => {
    const payload: DragPayload = { recipeId, fromDay: day };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/json', JSON.stringify(payload));
  };

  const handleDrop = async (event: React.DragEvent<HTMLElement>, day: string) => {
    event.preventDefault();
    setDragTargetDay(null);
    const raw = event.dataTransfer.getData('application/json');
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as DragPayload;
      await onMoveRecipe(payload.fromDay, day, payload.recipeId);
    } catch (error) {
      console.error('Failed to move recipe', error);
    }
  };

  const handleTouchMove = async (targetDay: string) => {
    if (!moveRecipe || moveRecipe.day === targetDay) return;
    await onMoveRecipe(moveRecipe.day, targetDay, moveRecipe.recipeId);
    setMoveRecipe(null);
  };

  return (
    <div className="app-container pb-32 md:pb-16 pt-6 md:pt-10">
      <div data-testid="planner-header" className="planner-header">
        <h1 className="display-title min-w-0">{t('weeklyPlanner')}</h1>
        <div className="planner-actions">
          <button
            className="touch-button border border-[#DED8CD] bg-white text-[#914331] disabled:opacity-40"
            onClick={() => setClearState('confirm')}
            disabled={plannedMeals.length === 0}
            aria-label={t('clearPlan')}
            title={t('clearPlan')}
          ><Trash2 size={19} /></button>
          <button
            onClick={openBringPicker}
            disabled={plannedMeals.length === 0}
            data-bring-status={bringStatus}
            className="bring-compact active:scale-95 transition disabled:opacity-40"
            aria-label={t('sendWeekToBring')}
          >
            {bringStatus === 'opened' ? <Check size={16} /> : <ShoppingCart size={16} />}
            <span>Bring</span>
          </button>
        </div>
      </div>

      {clearState !== 'closed' && (
        <PlannerPicker title={t('clearPlanTitle')} subtitle={t('weeklyPlanner')} closeLabel={t('closeWindow')}
          onClose={() => setClearState('closed')}>
          <p className="mb-2 text-[#5F584F]">{t('clearPlanHint')}</p>
          {clearState === 'error' && <p role="alert" className="text-[#914331]">{t('clearPlanFailed')}</p>}
          <button className="min-h-12 rounded-2xl bg-[#A43F2B] text-white font-semibold" disabled={clearState === 'saving'}
            onClick={async () => {
              setClearState('saving');
              const saved = await onClearPlan();
              if (saved) {
                setSelectedMealKeys(new Set());
                setBringStatus('idle');
              }
              setClearState(saved ? 'closed' : 'error');
            }}>{t('clearPlan')}</button>
          <button className="min-h-12 rounded-2xl bg-[#EEE8DD] font-semibold" onClick={() => setClearState('closed')}>{t('cancel')}</button>
        </PlannerPicker>
      )}

      {!isBringPickerOpen && bringStatus === 'error' && (
        <p className="mt-3 text-sm font-semibold text-[#9E4938]" role="alert">{t('bringShareError')}</p>
      )}
      {!isBringPickerOpen && bringStatus === 'sign-in-required' && (
        <p className="mt-3 text-sm font-semibold text-[#9E4938]" role="alert">{t('bringSignInRequired')}</p>
      )}
      {!isBringPickerOpen && bringStatus === 'not-configured' && (
        <p className="mt-3 text-sm font-semibold text-[#9E4938]" role="alert">{t('bringNotConfigured')}</p>
      )}

      <div className="mt-7 md:mt-10 space-y-4 md:space-y-5">
        {dayOrder.map((day, dayIndex) => {
          const dayRecipes = (plan[day] || []).map(getRecipe).filter(Boolean) as Recipe[];
          const isAdding = activeDayForAdd === day;
          const isDropTarget = dragTargetDay === day;

          return (
            <section
              key={day}
              data-planner-day={day}
              data-today={dayIndex === 0 ? 'true' : undefined}
              onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setDragTargetDay(day); }}
              onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragTargetDay(null); }}
              onDrop={event => void handleDrop(event, day)}
              className={`relative overflow-hidden rounded-[1.75rem] border bg-white/80 shadow-[0_14px_45px_rgba(47,43,37,0.06)] transition ${isDropTarget ? 'border-[#D95D39] ring-4 ring-[#D95D39]/10' : 'border-[#DED8CD]'}`}
            >
              <div className="min-h-[70px] px-4 md:px-6 flex items-center gap-3 border-b border-[#EEE8DD]">
                <span className="h-10 w-10 shrink-0 rounded-full grid place-items-center bg-[#F2ECE3] text-sm font-semibold text-[#756E64]">{String(dayIndex + 1).padStart(2, '0')}</span>
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl md:text-2xl text-[#2D2A26]">{dayName(day)}</h2>
                    {dayIndex === 0 && <span className="rounded-full bg-[#E2E8D7] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#526647]">{t('today')}</span>}
                  </div>
                </div>
                <button
                  onClick={() => openRecipePicker(day)}
                  className="touch-button bg-[#2D2A26] text-white grid place-items-center shadow-md active:scale-90 transition"
                  aria-label={t('addRecipeToDay', { day: dayName(day) })}
                ><Plus size={20} /></button>
              </div>

              <div className={isDropTarget ? 'bg-[#F8EDE6]' : 'bg-[#FAF7F1]'}>
                {dayRecipes.length === 0 ? (
                  <button onClick={() => openRecipePicker(day)} className="w-full min-h-20 md:min-h-24 flex items-center justify-center gap-2 text-[#756E64] active:bg-[#F2ECE3]">
                    <CalendarDays size={26} strokeWidth={1.4} />
                    <span className="text-sm font-medium">{t('planSomething')}</span>
                  </button>
                ) : (
                  <div className="flex gap-3 overflow-x-auto no-scrollbar p-3 md:p-4 snap-x">
                    {dayRecipes.map((recipe, index) => (
                      <div
                        key={`${day}-${recipe.id}-${index}`}
                        role="button"
                        tabIndex={0}
                        aria-label={t('openRecipe', { title: recipe.title })}
                        onClick={() => onOpenRecipe(recipe.id)}
                        onKeyDown={event => {
                          if (event.target !== event.currentTarget) return;
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onOpenRecipe(recipe.id);
                          }
                        }}
                        draggable
                        onDragStart={event => handleDragStart(event, day, recipe.id)}
                        onDragEnd={() => setDragTargetDay(null)}
                        className="relative flex min-w-0 w-[150px] max-w-full sm:w-[180px] md:w-[210px] shrink-0 flex-col rounded-[1.2rem] overflow-hidden bg-white snap-start shadow-sm group"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden bg-[#DDD5C8]">
                          <img src={getRecipeImageSource(recipe)} onError={event => { event.currentTarget.src = DEFAULT_RECIPE_IMAGE; }} alt="" className="block h-full w-full max-w-full object-cover" style={{ width: '100%', maxWidth: '100%' }} loading="lazy" decoding="async" />
                          <div className="absolute inset-0 bg-gradient-to-b from-black/10 to-transparent" />
                          <div className="absolute top-2 left-2 hidden md:flex h-8 w-8 rounded-full bg-white/85 items-center justify-center cursor-grab"><GripVertical size={15} /></div>
                          <div className="absolute top-2 right-2 flex gap-1">
                            <button onClick={event => { event.stopPropagation(); setMoveRecipe({ day, recipeId: recipe.id }); }} className="touch-button bg-white/90 grid place-items-center text-[#2D2A26] active:scale-90" aria-label={t('moveRecipe', { title: recipe.title })}><ArrowRightLeft size={15} /></button>
                            <button onClick={event => { event.stopPropagation(); removeRecipeFromDay(day, recipe.id); }} className="touch-button bg-white/90 grid place-items-center text-[#8B4333] active:scale-90" aria-label={t('removeRecipeFromDay', { title: recipe.title, day: dayName(day) })}><X size={16} /></button>
                          </div>
                        </div>
                        <h3 className="planner-recipe-title p-3 text-[#2D2A26] font-semibold text-sm leading-tight">{recipe.title}</h3>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {isAdding && (
                <PlannerPicker
                  title={t('chooseRecipe')}
                  subtitle={t('addToDay', { day: dayName(day) })}
                  closeLabel={t('closeRecipePicker')}
                  onClose={() => setActiveDayForAdd(null)}
                  search={
                    <input
                      type="search"
                      aria-label={t('searchRecipes')}
                      placeholder={t('searchRecipes')}
                      value={query}
                      onChange={event => setQuery(event.target.value)}
                      className="mb-3 h-12 shrink-0 rounded-2xl border border-[#DED8CD] px-4"
                    />
                  }
                >
                  {matches.map(recipe => {
                    const planned = plan[day]?.includes(recipe.id);
                    return (
                      <button key={recipe.id} disabled={planned} onClick={() => addRecipeToDay(day, recipe.id)} className="min-h-[60px] flex items-center gap-3 rounded-2xl p-2 text-left bg-[#F5F0E7] enabled:md:hover:bg-[#E8DED1] disabled:bg-[#E2E8D7] disabled:text-[#42543B]">
                        <img src={getRecipeImageSource(recipe)} onError={event => { event.currentTarget.src = DEFAULT_RECIPE_IMAGE; }} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" loading="lazy" decoding="async" />
                        <span className="planner-recipe-title font-semibold">{recipe.title}</span>
                        {planned && <Check className="ml-auto shrink-0" size={20} aria-label={t('alreadyPlanned')} />}
                      </button>
                    );
                  })}
                  {matches.length === 0 && (
                    <p role="status" className="p-4 text-center">{t('nothingFound')}</p>
                  )}
                </PlannerPicker>
              )}
            </section>
          );
        })}
      </div>

      {moveRecipe && createPortal((
        <div className="fixed inset-0 z-[100] bg-black/35 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" style={{ zIndex: 100 }} onClick={() => setMoveRecipe(null)} role="dialog" aria-modal="true" aria-labelledby="move-meal-title">
          <div className="flex w-full min-w-0 max-w-full flex-col overflow-hidden rounded-t-[2rem] bg-[#FFFDF8] p-5 safe-bottom shadow-2xl sm:max-w-md sm:rounded-[2rem]" style={{ maxHeight: 'calc(100dvh - env(safe-area-inset-top))' }} onClick={event => event.stopPropagation()}>
            <div className="flex shrink-0 items-center justify-between">
              <div><p className="eyebrow">{t('moveMeal')}</p><h3 id="move-meal-title" className="font-display text-2xl mt-1">{t('chooseAnotherDay')}</h3></div>
              <button onClick={() => setMoveRecipe(null)} className="touch-button bg-[#EEE8DD]" aria-label={t('closeMoveMenu')}><X size={19} /></button>
            </div>
            <div className="mt-5 min-h-0 flex-1 overflow-y-auto overscroll-contain grid grid-cols-2 gap-2 pb-1">
              {dayOrder.filter(day => day !== moveRecipe.day).map(day => (
                <button key={day} data-move-day={day} onClick={() => void handleTouchMove(day)} className="min-h-12 rounded-2xl bg-[#F2ECE3] px-4 text-left font-semibold active:bg-[#D95D39] active:text-white">{dayName(day)}</button>
              ))}
            </div>
          </div>
        </div>
      ), document.body)}

      {isBringPickerOpen && createPortal((
        <div className="fixed inset-0 z-[100] flex max-w-full items-end justify-center overflow-x-hidden bg-black/35 p-0 backdrop-blur-sm sm:items-center sm:p-4" style={{ zIndex: 100 }} onClick={() => setIsBringPickerOpen(false)} role="dialog" aria-modal="true" aria-labelledby="bring-picker-title">
          <div className="flex w-full min-w-0 max-w-full flex-col overflow-hidden rounded-t-[2rem] bg-[#FFFDF8] shadow-2xl sm:max-w-lg sm:rounded-[2rem]" style={{ maxHeight: 'calc(100dvh - env(safe-area-inset-top))' }} onClick={event => event.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-[#EEE8DD] px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="eyebrow">Bring</p>
                <h2 id="bring-picker-title" className="font-display text-2xl">{t('chooseMealsForBring')}</h2>
              </div>
              <button onClick={() => setIsBringPickerOpen(false)} className="touch-button bg-[#EEE8DD]" aria-label={t('closeBringPicker')}><X size={19} /></button>
            </div>

            <p className="px-5 pt-4 text-sm text-[#756E64]">{t('chooseMealsForBringHint')}</p>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
              <div className="space-y-2">
                {plannedMeals.map(meal => {
                  const selected = selectedMealKeys.has(meal.key);
                  return (
                    <button
                      key={meal.key}
                      type="button"
                      role="checkbox"
                      aria-checked={selected}
                      onClick={() => toggleMealForBring(meal.key)}
                      className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl border p-2 text-left transition ${selected ? 'border-[#526647] bg-[#E8EEDF]' : 'border-[#E5DED3] bg-[#F7F3EB]'}`}
                    >
                      <img src={getRecipeImageSource(meal.recipe)} onError={event => { event.currentTarget.src = DEFAULT_RECIPE_IMAGE; }} alt="" className="h-12 w-12 shrink-0 rounded-xl object-cover" style={{ width: '3rem', maxWidth: '3rem', height: '3rem' }} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-bold uppercase tracking-[0.08em] text-[#756E64]">{dayName(meal.day)}</span>
                        <span className="planner-recipe-title block font-semibold">{meal.recipe.title}</span>
                      </span>
                      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${selected ? 'border-[#526647] bg-[#526647] text-white' : 'border-[#BDB5A9] bg-white text-transparent'}`}><Check size={16} /></span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-[#EEE8DD] px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              {bringStatus === 'error' && <p className="mb-3 text-sm font-semibold text-[#9E4938]" role="alert">{t('bringShareError')}</p>}
              {bringStatus === 'sign-in-required' && <p className="mb-3 text-sm font-semibold text-[#9E4938]" role="alert">{t('bringSignInRequired')}</p>}
              {bringStatus === 'not-configured' && <p className="mb-3 text-sm font-semibold text-[#9E4938]" role="alert">{t('bringNotConfigured')}</p>}
              {bringLink ? (
                <a href={bringLink} onClick={handleBringLinkClick} rel="external" data-bring-status={bringStatus} className="flex min-h-12 w-full min-w-0 max-w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-[#526647] px-4 font-semibold text-white active:scale-[0.98]">
                  <ShoppingCart size={18} />{t('sendSelectedToBring', { count: selectedMealKeys.size })}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setBringLinkRevision(revision => revision + 1)}
                  disabled={selectedMealKeys.size === 0 || bringStatus === 'preparing' || bringStatus === 'sign-in-required' || bringStatus === 'not-configured'}
                  data-bring-status={bringStatus}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#526647] px-4 font-semibold text-white disabled:opacity-40"
                >
                  <ShoppingCart size={18} />{bringStatus === 'preparing' ? t('preparingBring') : t('sendSelectedToBring', { count: selectedMealKeys.size })}
                </button>
              )}
            </div>
          </div>
        </div>
      ), document.body)}
    </div>
  );
};

export default WeeklyPlanner;
