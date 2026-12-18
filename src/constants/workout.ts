/**
 * 운동 기구 표시 이름과 시간 표기 등 공통 화면 규칙을 정의한다.
 * 입력 폼, 목록, 통계가 같은 기구 코드와 시간 형식을 사용하도록 한다.
 */

import type { EquipmentType } from '@/types/workout';

/** 기구 코드와 화면 표시 이름을 한 곳에서 관리한다. 기록 입력, 목록, 통계에서 동일한 이름을 사용한다. */
export const equipmentLabels: Record<EquipmentType, string> = {
  treadmill: '런닝머신',
  stair_climber: '천국의 계단',
  cycle: '실내 사이클',
  elliptical: '일립티컬',
  rower: '로잉머신',
  other: '기타',
};

/** 기구 선택 버튼에서 사용하는 고정 순서다. 객체의 키 순서와 화면 정렬을 일치시킨다. */
export const equipmentOptions = (Object.keys(equipmentLabels) as EquipmentType[]).map((value) => ({
  value,
  label: equipmentLabels[value],
}));

/**
 * 초 단위 운동 시간을 MM:SS 또는 HH:MM:SS 형식으로 변환한다.
 * 입력 폼과 목록의 시간 표기 규칙을 통일하고 잘못된 숫자는 빈 문자열로 반환한다.
 */
export function formatClockDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '';
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = String(Math.floor(total % 3600 / 60)).padStart(2, '0');
  const remainder = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${minutes}:${remainder}` : `${minutes}:${remainder}`;
}
