import { useCallback, useRef, useState } from 'react';

import { countWorkoutSessions, listWorkoutSessions } from '@/db/workout-repository';
import type { WorkoutSessionRecord } from '@/types/workout';

const PAGE_SIZE = 30;

function getRepositoryErrorMessage(error: unknown): string {
  void error;
  return '운동 기록을 불러오거나 저장하지 못했습니다. 다시 시도해 주세요.';
}

/** 운동 기록 목록의 페이지 로딩과 저장소 오류 상태를 관리합니다. */
export function useWorkoutSessions() {
  const [sessions, setSessions] = useState<WorkoutSessionRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const loadingMoreRef = useRef(false);
  const requestVersionRef = useRef(0);
  const sessionsRef = useRef<WorkoutSessionRecord[]>([]);

  const reload = useCallback(async (): Promise<boolean> => {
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
    } catch (error) {
      if (requestVersion !== requestVersionRef.current) return false;
      setErrorMessage(getRepositoryErrorMessage(error));
      return false;
    } finally {
      if (requestVersion === requestVersionRef.current) setIsLoading(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || sessionsRef.current.length >= totalCount) return;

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
    } catch (error) {
      if (requestVersion !== requestVersionRef.current) return;
      setErrorMessage(getRepositoryErrorMessage(error));
    } finally {
      loadingMoreRef.current = false;
      setIsLoadingMore(false);
    }
  }, [totalCount]);

  const clearError = useCallback(() => setErrorMessage(null), []);
  const reportError = useCallback((error: unknown) => {
    setErrorMessage(getRepositoryErrorMessage(error));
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
