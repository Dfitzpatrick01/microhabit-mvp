import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, SafeAreaView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

// ---- Helpers ----
const KEY_HABITS = 'mh.habits.v1';
const KEY_LEDGER = 'mh.ledger.v1';
const KEY_WALLET = 'mh.wallet.v1';
const todayStr = () => new Date().toDateString();
const uuid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

async function load(key, fallback) {
  try { const raw = await AsyncStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
  catch { return fallback; }
}
async function save(key, value) { await AsyncStorage.setItem(key, JSON.stringify(value)); }

function ensureDailyReset(h) {
  const last = h.lastDayResetISO ? new Date(h.lastDayResetISO) : null;
  const now = new Date();
  if (!last || last.toDateString() !== now.toDateString()) {
    return { ...h, timesToday: 0, lastDayResetISO: now.toISOString() };
  }
  return h;
}

function demoHabits() {
  const now = new Date().toISOString();
  return [
    { id: uuid(), title: 'Drink 8 cups of water', goal: 'Hydration', rewardCents: 5,  timesToday: 0, timesPerDayTarget: 8, streak: 0, lastDayResetISO: now, category: 'health' },
    { id: uuid(), title: 'Walk 5,000 steps',       goal: 'Steps',     rewardCents: 10, timesToday: 0, timesPerDayTarget: 1, streak: 0, lastDayResetISO: now, category: 'health' },
    { id: uuid(), title: 'Meditate 10 minutes',    goal: 'Mind',      rewardCents: 5,  timesToday: 0, timesPerDayTarget: 1, streak: 0, lastDayResetISO: now, category: 'mind' },
  ];
}

// ---- App ----
export default function App() {
  const [habits, setHabits] = useState([]);
  const [ledger, setLedger] = useState([]);   // {id, habitId, amountCents, direction, tsISO}
  const [walletCents, setWalletCents] = useState(0);
  const [newTitle, setNewTitle] = useState('');
  const [newReward, setNewReward] = useState('1');
  const [newTarget, setNewTarget] = useState('1');
  const [mode, setMode] = useState('invest'); // 'invest' | 'donate'

  useEffect(() => { (async () => {
      const h = await load(KEY_HABITS, demoHabits());
      const l = await load(KEY_LEDGER, []);
      const w = await load(KEY_WALLET, 0);
      setHabits(h.map(ensureDailyReset));
      setLedger(l);
      setWalletCents(w);
  })(); }, []);

  useEffect(() => { save(KEY_HABITS, habits); }, [habits]);
  useEffect(() => { save(KEY_LEDGER, ledger); }, [ledger]);
  useEffect(() => { save(KEY_WALLET, walletCents); }, [walletCents]);

  const totals = useMemo(() => {
    const invested = ledger.filter(x => x.direction === 'invest').reduce((s, x) => s + x.amountCents, 0);
    const donated  = ledger.filter(x => x.direction === 'donate').reduce((s, x) => s + x.amountCents, 0);
    return { invested, donated };
  }, [ledger]);

  function onCompleteHabit(habit) {
    const now = new Date();

    // increment today count + streak
    const upd = habits.map(h => h.id === habit.id
      ? { ...ensureDailyReset(h), timesToday: h.timesToday + 1, lastCompletedISO: now.toISOString() }
      : ensureDailyReset(h)
    );
    const targetMet = (habit.timesToday + 1) >= habit.timesPerDayTarget;
    const finalHabits = upd.map(h => {
      if (h.id !== habit.id) return h;
      if (targetMet) {
        const prevDay = h.lastCompletedISO ? new Date(h.lastCompletedISO).toDateString() : null;
        const today = now.toDateString();
        const streak = prevDay && prevDay === today ? h.streak : h.streak + 1;
        return { ...h, streak };
      }
      return h;
    });
    setHabits(finalHabits);

    // add ledger item
    const item = { id: uuid(), habitId: habit.id, amountCents: habit.rewardCents, direction: mode, tsISO: now.toISOString() };
    setLedger([item, ...ledger]);

    // simulated wallet change
    if (mode === 'invest') setWalletCents(walletCents + habit.rewardCents);
    else setWalletCents(Math.max(0, walletCents - habit.rewardCents));
  }

  function addHabit() {
    const title = newTitle.trim();
    const r = parseInt(newReward || '1', 10);
    const t = parseInt(newTarget || '1', 10);
    if (!title) return Alert.alert('Add Habit', 'Please enter a title.');
    if (Number.isNaN(r) || r < 1) return Alert.alert('Add Habit', 'Reward must be positive (in cents).');
    if (Number.isNaN(t) || t < 1) return Alert.alert('Add Habit', 'Target must be at least 1 per day.');

    const h = { id: uuid(), title, goal: title, rewardCents: r, timesToday: 0, timesPerDayTarget: t, streak: 0, lastDayResetISO: new Date().toISOString(), category: 'custom' };
    setHabits([h, ...habits]);
    setNewTitle(''); setNewReward('1'); setNewTarget('1');
  }

  function removeHabit(id) {
    Alert.alert('Delete habit?', 'This will remove it from your list.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => setHabits(habits.filter(h => h.id !== id)) },
    ]);
  }

  function clearToday() {
    const now = new Date().toISOString();
    setHabits(habits.map(h => ({ ...h, timesToday: 0, lastDayResetISO: now })));
  }

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.h1}>MicroHabit Marketplace – MVP</Text>

      <View style={styles.rowBetween}>
        <Text style={styles.kpi}>Wallet: ${(walletCents / 100).toFixed(2)}</Text>
        <Text style={styles.kpi}>Invested: ${(totals.invested / 100).toFixed(2)} • Donated: ${(totals.donated / 100).toFixed(2)}</Text>
      </View>

      <View style={styles.modeRow}>
        <TouchableOpacity onPress={() => setMode('invest')} style={[styles.modeBtn, mode === 'invest' && styles.modeActive]}>
          <Text style={styles.modeText}>Invest Mode</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setMode('donate')} style={[styles.modeBtn, mode === 'donate' && styles.modeActive]}>
          <Text style={styles.modeText}>Donate Mode</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={clearToday} style={[styles.modeBtn, { backgroundColor: '#eee' }]}>
          <Text>Reset Today</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.h2}>Add Habit</Text>
        <TextInput placeholder="Habit title (e.g., Drink 8 cups of water)" value={newTitle} onChangeText={setNewTitle} style={styles.input} />
        <View style={styles.rowBetween}>
          <TextInput placeholder="Reward (¢)" keyboardType="number-pad" value={newReward} onChangeText={setNewReward} style={[styles.input, styles.inputHalf]} />
          <TextInput placeholder="Target/day" keyboardType="number-pad" value={newTarget} onChangeText={setNewTarget} style={[styles.input, styles.inputHalf]} />
        </View>
        <TouchableOpacity onPress={addHabit} style={styles.primaryBtn}>
          <Text style={styles.primaryText}>Add</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.h2}>Today • {todayStr()}</Text>
      <FlatList
        data={habits}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 40 }}
        renderItem={({ item }) => (
          <View style={styles.habitCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.habitTitle}>{item.title}</Text>
              <Text style={styles.habitMeta}>Target {item.timesPerDayTarget}/day • Reward ${(item.rewardCents/100).toFixed(2)}</Text>
              <Text style={styles.habitMeta}>Streak: {item.streak} • Completed today: {item.timesToday}</Text>
            </View>
            <TouchableOpacity onPress={() => onCompleteHabit(item)} style={styles.completeBtn}>
              <Text style={styles.completeText}>Done</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => removeHabit(item.id)} style={styles.deleteBtn}>
              <Text style={{ color: '#fff' }}>✕</Text>
            </TouchableOpacity>
          </View>
        )}
      />

      <Text style={styles.h2}>Recent Transactions</Text>
      <FlatList
        data={ledger}
        keyExtractor={(x) => x.id}
        ListEmptyComponent={<Text style={{ color: '#666' }}>No transactions yet. Complete a habit to trigger one.</Text>}
        renderItem={({ item }) => (
          <View style={styles.txRow}>
            <Text style={{ flex: 1 }}>{item.direction === 'invest' ? '📈 Invest' : '💚 Donate'} • ${(item.amountCents/100).toFixed(2)}</Text>
            <Text style={{ color: '#666' }}>{new Date(item.tsISO).toLocaleTimeString()}</Text>
          </View>
        )}
      />
      <View style={{ height: 24 }} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f8fafc' },
  h1: { fontSize: 22, fontWeight: '800', marginBottom: 8 },
  h2: { fontSize: 18, fontWeight: '700', marginVertical: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  kpi: { fontSize: 14, fontWeight: '600' },
  modeRow: { flexDirection: 'row', gap: 8, marginVertical: 8 },
  modeBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: '#e2e8f0', backgroundColor: '#fff' },
  modeActive: { backgroundColor: '#dbeafe', borderColor: '#93c5fd' },
  modeText: { fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, padding: 10, marginVertical: 6 },
  inputHalf: { flex: 1, marginHorizontal: 4 },
  primaryBtn: { backgroundColor: '#111827', padding: 12, borderRadius: 12, alignItems: 'center', marginTop: 6 },
  primaryText: { color: '#fff', fontWeight: '700' },
  habitCard: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#e5e7eb', marginBottom: 8 },
  habitTitle: { fontSize: 16, fontWeight: '700' },
  habitMeta: { color: '#6b7280', fontSize: 12, marginTop: 2 },
  completeBtn: { backgroundColor: '#22c55e', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, marginLeft: 8 },
  completeText: { color: '#fff', fontWeight: '800' },
  deleteBtn: { backgroundColor: '#ef4444', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 10, marginLeft: 6 },
  txRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#eee' },
});
