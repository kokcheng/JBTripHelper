import { useMemo } from 'react';
import { ChecklistView } from './components/ChecklistView';
import { Layout } from './components/Layout';
import { MoneyView } from './components/MoneyView';
import { PlacesView } from './components/PlacesView';
import { PlanView } from './components/PlanView';
import { PwaUpdatePrompt } from './components/PwaUpdatePrompt';
import { TodayView } from './components/TodayView';
import { useHashTab } from './hooks/useHashTab';
import { useInstallPrompt } from './hooks/useInstallPrompt';
import { useSnapshot } from './hooks/useSnapshot';
import { useTheme } from './hooks/useTheme';
import { useTripState } from './hooks/useTripState';
import { resolveEffectiveRate } from './lib/money';

export function App() {
  const [activeTab, navigate] = useHashTab();
  const { theme, systemIsDark, setTheme } = useTheme();
  const installState = useInstallPrompt();
  const { snapshot, loading: snapshotLoading, isOffline, refresh } = useSnapshot();

  const {
    state,
    updateTrip,
    addStop,
    removeStop,
    moveStop,
    updateStopDuration,
    duplicateCurrentPlan,
    restoreSavedCopy,
    clearCurrentPlan,
    toggleFavorite,
    toggleChecklistItem,
    resetChecklistForDate,
    setManualRateOverride,
    setConverter,
    updateBudget,
    addExpense,
    updateExpense,
    deleteExpense,
  } = useTripState();

  const effectiveRate = useMemo(
    () =>
      resolveEffectiveRate(snapshot?.fx.data?.rate ?? null, state.money.manualRateOverride).rate,
    [snapshot, state.money.manualRateOverride],
  );

  const plannedPlaceIds = useMemo(() => state.trip.stops.map((s) => s.placeId), [state.trip.stops]);

  return (
    <>
      <Layout
        activeTab={activeTab}
        onSelectTab={navigate}
        isOffline={isOffline}
        snapshotGeneratedAt={snapshot?.generatedAt ?? null}
        theme={theme}
        systemIsDark={systemIsDark}
        onSetTheme={setTheme}
        installState={installState}
      >
        {activeTab === 'today' && (
          <TodayView
            trip={state.trip}
            money={state.money}
            snapshot={snapshot}
            snapshotLoading={snapshotLoading}
            isOffline={isOffline}
            onUpdateTrip={updateTrip}
            onSetManualRate={setManualRateOverride}
            onSetConverter={setConverter}
            onRefreshSnapshot={refresh}
            onNavigate={navigate}
          />
        )}

        {activeTab === 'plan' && (
          <PlanView
            trip={state.trip}
            savedCopy={state.savedCopy}
            effectiveRate={effectiveRate}
            onUpdateTrip={updateTrip}
            onAddStop={addStop}
            onRemoveStop={removeStop}
            onMoveStop={moveStop}
            onUpdateStopDuration={updateStopDuration}
            onDuplicatePlan={duplicateCurrentPlan}
            onRestoreCopy={restoreSavedCopy}
            onClearPlan={clearCurrentPlan}
            onNavigate={navigate}
          />
        )}

        {activeTab === 'places' && (
          <PlacesView
            favorites={state.favorites}
            plannedPlaceIds={plannedPlaceIds}
            onToggleFavorite={toggleFavorite}
            onAddToPlan={(placeId) => addStop(placeId, 60)}
          />
        )}

        {activeTab === 'money' && (
          <MoneyView
            money={state.money}
            snapshot={snapshot}
            snapshotLoading={snapshotLoading}
            onSetManualRate={setManualRateOverride}
            onSetConverter={setConverter}
            onUpdateBudget={updateBudget}
            onAddExpense={addExpense}
            onUpdateExpense={updateExpense}
            onDeleteExpense={deleteExpense}
          />
        )}

        {activeTab === 'checklist' && (
          <ChecklistView
            tripDate={state.trip.tripDate}
            transportMode={state.trip.transportMode}
            checkedMap={state.checklistByDate[state.trip.tripDate] ?? {}}
            onToggleItem={(itemId) => toggleChecklistItem(state.trip.tripDate, itemId)}
            onResetForDate={() => resetChecklistForDate(state.trip.tripDate)}
          />
        )}
      </Layout>

      <PwaUpdatePrompt />
    </>
  );
}

export default App;
