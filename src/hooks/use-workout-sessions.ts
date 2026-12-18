/**
 * 운동 기록 목록의 페이지 조회, 전체 개수, 로딩 및 오류 상태를 관리한다.
 * 이전 요청의 응답이 새로고침된 목록을 덮어쓰거나 페이지가 중복 추가되지 않도록 요청 버전을 사용한다.
 */

import { useCallback, useRef, useState } from 'react';

import { countWorkoutSessions, listWorkoutSessions } from '@/db/workout-repository';
import type { WorkoutSessionRecord } from '@/types/workout';

const PAGE_SIZE = 30;

// 저장소 내부 오류 상세를 노출하지 않고 동일한 사용자 안내를 사용한다.
const REPOSITORY_ERROR = '운동 기록을 불러오거나 저장하지 못했습니다. 다시 시도해 주세요.';

/** 운동 기록 목록의 페이지 로딩과 저장소 오류 상태를 관리한다. */
export function useWorkoutSessions() {
  const [sessions, setSessions] = useState<WorkoutSessionRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const loadingMoreRef = useRef(false);
  const reloadingRef = useRef(false);
  const requestVersionRef = useRef(0);
  const sessionsRef = useRef<WorkoutSessionRecord[]>([]);

  const reload = useCallback(async (): Promise<boolean> => {
    reloadingRef.current = true;
    const requestVersion = ++requestVersionRef.current;
    setErrorMessage(null);
    setIsLoading(true);
    try {
      const [rows, count] = await Promise.all([
        listWorkoutSessions(PAGE_SIZE, 0),
        countWorkoutSessions(),
      ]);
      if (requestVersion !== requestVersionRef.current) return false;
      sessionsRef.current = rows;
      setSessions(rows);
      setTotalCount(count);
      return true;
    } catch {
      if (requestVersion !== requestVersionRef.current) return false;
      setErrorMessage(REPOSITORY_ERROR);
      return false;
    } finally {
      if (requestVersion === requestVersionRef.current) {
        reloadingRef.current = false;
        setIsLoading(false);
      }
    }
  }, []);

  const loadMore = useCallback(async () => {
    // 첫 페이지를 다시 불러오는 동안 기존 offset으로 다음 페이지를 조회하면 중복 기록이 발생할 수 있다.
    if (reloadingRef.current || loadingMoreRef.current || sessionsRef.current.length >= totalCount) return;

    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    const requestVersion = requestVersionRef.current;
    try {
      const offset = sessionsRef.current.length;
      const rows = await listWorkoutSessions(PAGE_SIZE, offset);
      if (requestVersion !== requestVersionRef.current) return;
      const nextRows = [...sessionsRef.current, ...rows];
      sessionsRef.current = nextRows;
      setSessions(nextRows);
      setErrorMessage(null);
    } catch {
      if (requestVersion !== requestVersionRef.current) return;
      setErrorMessage(REPOSITORY_ERROR);
    } finally {
      loadingMoreRef.current = false;
      setIsLoadingMore(false);
    }
  }, [totalCount]);

  const clearError = useCallback(() => setErrorMessage(null), []);
  const reportError = useCallback((_error: unknown) => {
    setErrorMessage(REPOSITORY_ERROR);
  }, []);

  return {
    sessions,
    totalCount,
    hasMore: sessions.length < totalCount,
    isLoading,
    isLoadingMore,
    errorMessage,
    reload,
    loadMore,
    clearError,
    reportError,
  };
}
