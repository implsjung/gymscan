/**
 * 사용자 설정과 파일 입출력, Health Connect와 위젯 관리 화면을 제공한다.
 * 설정값은 영구 저장하고 외부 작업은 중복 실행 방지 및 오류 안내를 통해 관리한다.
 */

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccentColor, BorderColor, BottomTabInset, MaxContentWidth } from '@/constants/theme';
import { defaultPreferences, getPreferences, savePreferences } from '@/db/preferences';
import { exportBackup, exportCsv, restoreBackup } from '@/db/backup';
import { pickBackupFile, shareBackupFile } from '@/db/backup-files';
import { configureReminder } from '@/notifications/reminders';
import { clearOcrCorrections } from '@/ocr/correction-learning';
import { checkHealthConnectAvailability, openHealthSettings } from '@/health/health-sync';
import { getPendingHealth, retryPendingHealth } from '@/health/sync-queue';
import { refreshWorkoutWidget } from '@/widgets/refresh-widget';

const GOAL_LABELS = ['운동 횟수 (회)', '운동 시간 (분)', '칼로리 (kcal)'];

/** 설정 화면의 공통 카드다. 기능별 제목과 조작 요소를 동일한 레이아웃으로 배치한다. */
function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.card}><Text style={styles.heading}>{title}</Text>{children}</View>;
}

/** 비동기 처리 중에는 다른 설정 작업과 중복 실행을 방지하는 공통 버튼이다. */
function SettingsButton({ label, disabled, onPress, primary = false }: { label: string; disabled: boolean; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} accessibilityRole="button" style={[styles.button, primary ? styles.primaryButton : styles.secondaryButton, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, primary ? styles.primaryButtonText : styles.secondaryButtonText]}>{label}</Text>
    </Pressable>
  );
}

/**
 * 목표, OCR 학습, Health Connect, 알림, 백업 및 위젯의 사용자 설정을 관리한다.
 * 화면 포커스 시 저장값을 읽고, 입력 중인 설정은 저장 버튼을 누를 때만 영구 저장한다.
 * 파일 공유·복원·외부 전송은 각각 명시적인 버튼으로 실행한다.
 */
export default function SettingsScreen() {
  const [settings, setSettings] = useState(defaultPreferences);
  const [goals, setGoals] = useState(() => [String(defaultPreferences.weeklyWorkouts), String(defaultPreferences.weeklyMinutes), String(defaultPreferences.weeklyCalories)]);
  const [status, setStatus] = useState('');
  const [pending, setPending] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState('');
  const busyRef = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.all([getPreferences(), getPendingHealth(), checkHealthConnectAvailability()])
      .then(([value, queue, health]) => {
        if (!active) return;
        setSettings(value);
        setGoals([String(value.weeklyWorkouts), String(value.weeklyMinutes), String(value.weeklyCalories)]);
        setPending(queue);
        setAvailable(health.available ? '사용 가능' : health.message);
      })
      .catch((error) => { if (active) setStatus(String(error)); })
      .finally(() => { if (active) setLoading(false); });
    // 설정 화면에서 이탈한 뒤 완료된 조회가 새 화면 상태를 덮어쓰지 않도록 한다.
    return () => { active = false; };
  }, []));

  /** 파일 입출력과 설정 변경을 같은 실행 잠금 및 오류 처리로 관리한다. */
  const run = async (action: () => Promise<string>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setStatus('');
    try { setStatus(await action()); }
    catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
    finally { busyRef.current = false; setBusy(false); }
  };

  /** 사용자 입력을 검증하고 알림 예약이 변경된 경우에만 OS 예약을 새로 구성한다. */
  const save = () => run(async () => {
    const values = goals.map(Number);
    if (values.some((value) => !Number.isSafeInteger(value) || value <= 0)) throw new Error('목표는 1 이상의 정수로 입력해 주세요.');
    const previous = await getPreferences();
    let reminderId = previous.reminderId;
    if (Platform.OS !== 'web' && (settings.reminderEnabled !== previous.reminderEnabled || settings.reminderTime !== previous.reminderTime || (settings.reminderEnabled && !reminderId))) {
      reminderId = await configureReminder(settings.reminderEnabled, settings.reminderTime, previous.reminderId);
    }
    const next = { ...settings, weeklyWorkouts: values[0], weeklyMinutes: values[1], weeklyCalories: values[2], reminderId };
    await savePreferences(next);
    setSettings(next);
    await refreshWorkoutWidget().catch(() => {});
    return '설정을 저장했습니다.';
  });

  /** 대기열의 최신 결과를 조회하여 수동 전송 성공 건수와 남은 오류를 화면에 반영한다. */
  const retryHealth = () => run(async () => {
    const count = await retryPendingHealth(true);
    setPending(await getPendingHealth());
    return `${count}건 전송 완료`;
  });

  /** 검증된 백업 텍스트를 복원한 뒤 홈 화면 위젯 집계도 갱신한다. */
  const restore = () => run(async () => {
    const text = await pickBackupFile();
    if (!text) return '복원을 취소했습니다.';
    const count = await restoreBackup(text);
    await refreshWorkoutWidget().catch(() => {});
    return `${count}건 복원했습니다. 중복 기록은 건너뛰었습니다.`;
  });

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.page}>
          <Text style={styles.title}>설정</Text>
          {loading ? <ActivityIndicator color={AccentColor} /> : (
            <>
              <SettingsSection title="주간 운동 목표">
                {GOAL_LABELS.map((label, index) => (
                  <View key={label} style={styles.row}>
                    <Text style={styles.label}>{label}</Text>
                    <TextInput accessibilityLabel={label} style={styles.input} keyboardType="number-pad" editable={!busy} value={goals[index]}
                      onChangeText={(text) => setGoals((current) => current.map((value, i) => index === i ? text : value))} />
                  </View>
                ))}
              </SettingsSection>

              <SettingsSection title="OCR 학습">
                <View style={styles.row}>
                  <Text style={styles.label}>수정 패턴 학습</Text>
                  <Switch disabled={busy} value={settings.learnOcr} onValueChange={(learnOcr) => setSettings((value) => ({ ...value, learnOcr }))} />
                </View>
                <Text style={styles.caption}>반복 확인된 숫자 보정만 낮은 신뢰도의 인식값에 적용합니다.</Text>
                <SettingsButton label="학습 데이터 초기화" disabled={busy} onPress={() => void run(async () => {
                  await clearOcrCorrections();
                  return '학습 데이터를 초기화했습니다.';
                })} />
              </SettingsSection>

              {Platform.OS === 'android' && (
                <SettingsSection title="Health Connect">
                  <Text style={styles.caption}>{available}</Text>
                  <View style={styles.row}>
                    <Text style={styles.label}>자동 전송 및 재시도</Text>
                    <Switch disabled={busy} value={settings.autoSync} onValueChange={(autoSync) => setSettings((value) => ({ ...value, autoSync }))} />
                  </View>
                  <Text style={styles.caption}>전송 대기 {Object.keys(pending).length}건</Text>
                  {Object.entries(pending).slice(0, 3).map(([id, message]) => <Text key={id} style={styles.caption}>기록 #{id}: {message}</Text>)}
                  <SettingsButton label="대기 기록 다시 보내기" disabled={busy} onPress={() => void retryHealth()} />
                  <SettingsButton label="Health Connect 설정 열기" disabled={busy} onPress={openHealthSettings} />
                </SettingsSection>
              )}

              {Platform.OS !== 'web' && (
                <SettingsSection title="운동 알림">
                  <View style={styles.row}>
                    <Text style={styles.label}>매일 운동 및 목표 달성 알림</Text>
                    <Switch disabled={busy} value={settings.reminderEnabled} onValueChange={(reminderEnabled) => setSettings((value) => ({ ...value, reminderEnabled }))} />
                  </View>
                  <View style={styles.row}>
                    <Text style={styles.label}>시간 (24시간)</Text>
                    <TextInput style={styles.input} accessibilityLabel="알림 시간" value={settings.reminderTime} editable={!busy}
                      onChangeText={(reminderTime) => setSettings((value) => ({ ...value, reminderTime }))} placeholder="19:00" />
                  </View>
                </SettingsSection>
              )}
              <SettingsButton label="설정 저장" disabled={busy} onPress={() => void save()} primary />

              <SettingsSection title="운동 기록 백업">
                <Text style={styles.caption}>CSV는 표 계산용이며 JSON은 기록 복원용입니다. 사진 파일과 외부 연동 ID는 포함되지 않습니다.</Text>
                <SettingsButton label="CSV 내보내기" disabled={busy} onPress={() => void run(async () => {
                  await shareBackupFile('gymscan.csv', await exportCsv(), 'text/csv');
                  return 'CSV를 내보냈습니다.';
                })} />
                <SettingsButton label="JSON 백업" disabled={busy} onPress={() => void run(async () => {
                  await shareBackupFile('gymscan-backup.json', await exportBackup(), 'application/json');
                  return '백업을 내보냈습니다.';
                })} />
                <SettingsButton label="JSON 기록 복원" disabled={busy} onPress={() => void restore()} />
              </SettingsSection>

              {Platform.OS !== 'web' && (
                <SettingsSection title="홈 화면 위젯">
                  <Text style={styles.caption}>휴대폰 홈 화면을 길게 눌러 GymScan 위젯을 추가하세요.</Text>
                  <SettingsButton label="위젯 최신 정보 갱신" disabled={busy} onPress={() => void run(async () => {
                    await refreshWorkoutWidget();
                    return '위젯을 갱신했습니다.';
                  })} />
                </SettingsSection>
              )}
            </>
          )}
          {busy && <ActivityIndicator color="#0284C7" />}
          {status ? <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F8FA' },
  scroll: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: BottomTabInset + 24, alignItems: 'center' },
  page: { width: '100%', maxWidth: MaxContentWidth, gap: 16 },
  title: { color: '#191F28', fontSize: 25, fontWeight: '700' },
  card: { padding: 18, gap: 14, backgroundColor: '#fff', borderRadius: 18 },
  heading: { color: '#191F28', fontSize: 17, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  label: { color: '#334155', fontSize: 14, flex: 1 },
  input: { width: 104, borderWidth: 1, borderColor: BorderColor, padding: 10, borderRadius: 10, color: '#191F28', textAlign: 'right', backgroundColor: '#F7F8FA' },
  caption: { color: '#64748B', fontSize: 12, lineHeight: 18 },
  button: { padding: 14, borderRadius: 12, alignItems: 'center' },
  primaryButton: { backgroundColor: AccentColor },
  secondaryButton: { backgroundColor: '#EEF1F4' },
  buttonText: { fontWeight: '700', fontSize: 14 },
  primaryButtonText: { color: '#fff' },
  secondaryButtonText: { color: '#333D4B' },
  disabled: { opacity: 0.5 },
  status: { backgroundColor: '#E0F2FE', color: '#075985', borderRadius: 10, padding: 12 },
});
