import React, { useState } from 'react';
import { CalendarPlus, Check, Flame, Users } from 'lucide-react';
import { DEFAULT_RECIPE_IMAGE, getRecipeImageSource, Recipe } from '../types';
import PlannerPicker from './PlannerPicker';
import { useLanguage } from '../i18n';

interface DishCardProps {
  recipe: Recipe;
  onClick: () => void;
  onAddToDay: (day: string, recipeId: string) => Promise<void>;
  dayOrder: string[];
  plannedDays: string[];
  prioritizeImage?: boolean;
}

const DishCard: React.FC<DishCardProps> = ({ recipe, onClick, onAddToDay, dayOrder, plannedDays, prioritizeImage = false }) => {
  const { t, dayName } = useLanguage();
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [savedDay, setSavedDay] = useState<string | null>(null);

  const caloriesPerPortion = Math.round(recipe.nutrition.calories / Math.max(1, recipe.portions));

  const handleAddToDay = async (event: React.MouseEvent<HTMLButtonElement>, day: string) => {
    event.stopPropagation();
    await onAddToDay(day, recipe.id);
    setSavedDay(day);
    setIsPickerOpen(false);
    window.setTimeout(() => setSavedDay(current => (current === day ? null : current)), 1600);
  };

  const togglePicker = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setIsPickerOpen(current => !current);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onClick();
    }
  };

  return (
    <>
      <article
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={handleKeyDown}
        className="recipe-card group relative min-w-0 w-full cursor-pointer rounded-[1.35rem] md:rounded-[1.75rem] overflow-hidden bg-white shadow-[0_12px_32px_rgba(47,43,37,0.10)] transition duration-300 md:hover:-translate-y-1 md:hover:shadow-[0_20px_45px_rgba(47,43,37,0.16)] focus:outline-none focus:ring-4 focus:ring-[#D95D39]/25"
        aria-label={t('openRecipe', { title: recipe.title })}
      >
        <div className="recipe-card-image relative overflow-hidden bg-[#DED8CD]">
          <img
            src={getRecipeImageSource(recipe.imageUri)}
            onError={event => { event.currentTarget.src = DEFAULT_RECIPE_IMAGE; }}
            alt=""
            className="block h-full w-full max-w-full object-cover transition duration-700 md:group-hover:scale-[1.04]"
            style={{ width: '100%', maxWidth: '100%' }}
            decoding="async"
            loading={prioritizeImage ? 'eager' : 'lazy'}
            fetchPriority={prioritizeImage ? 'high' : 'low'}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />

          <button
            aria-haspopup="dialog"
            onClick={togglePicker}
            className={`absolute right-2.5 top-2.5 md:right-4 md:top-4 h-11 w-11 rounded-full grid place-items-center backdrop-blur-md border border-white/30 shadow-lg transition active:scale-90 ${savedDay ? 'bg-[#A8B79A] text-[#263020]' : 'bg-white/90 text-[#2D2A26]'}`}
            aria-label={savedDay ? t('addedToDay', { day: dayName(savedDay) }) : t('addToPlanner')}
          >
            {savedDay ? <Check size={19} /> : <CalendarPlus size={19} />}
          </button>
        </div>

        <div className="recipe-card-copy text-[#2D2A26]">
          <h3 className="recipe-card-title font-display text-lg leading-[1.15] sm:text-xl md:text-2xl">{recipe.title}</h3>
          <div className="recipe-card-stats flex items-center gap-1.5 sm:gap-3 text-[11px] sm:text-xs text-[#756E64]">
            <span className="flex items-center gap-1"><Users size={13} /> {recipe.portions}</span>
            <span className="h-1 w-1 rounded-full bg-[#B7AFA3]" />
            <span className="flex min-w-0 items-center gap-1"><Flame size={13} className="shrink-0" /> {t('caloriesPerPortion', { count: caloriesPerPortion })}</span>
          </div>
        </div>

      </article>
      {isPickerOpen && (
        <PlannerPicker title={t('chooseDay')} subtitle={recipe.title} closeLabel={t('closeDayPicker')} onClose={() => setIsPickerOpen(false)}>
          {dayOrder.map((day, index) => {
            const planned = plannedDays.includes(day);
            return (
              <button
                key={day}
                data-add-day={day}
                disabled={planned}
                onClick={event => void handleAddToDay(event, day)}
                className="flex items-center gap-3 min-h-14 rounded-2xl bg-[#F2ECE3] px-4 text-left font-semibold enabled:md:hover:bg-[#E8DED1] disabled:bg-[#E2E8D7] disabled:text-[#42543B]"
              >
                {dayName(day)}
                {index === 0 && <span className="text-sm font-medium text-[#526647]">{t('today')}</span>}
                {planned
                  ? <Check className="ml-auto" size={20} aria-label={t('alreadyPlanned')} />
                  : <CalendarPlus className="ml-auto text-[#756E64]" size={19} />}
              </button>
            );
          })}
        </PlannerPicker>
      )}
    </>
  );
};

export default DishCard;
