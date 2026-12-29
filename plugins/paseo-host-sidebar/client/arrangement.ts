import { defineSettings } from '@getpaseo/plugin'
import { useSettings } from '@getpaseo/plugin/client'
import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'

export const projectSorts = ['name', 'activity', 'manual'] as const
export const workspaceSorts = ['lastPrompt', 'created', 'manual'] as const
export type ProjectSort = (typeof projectSorts)[number]
export type WorkspaceSort = (typeof workspaceSorts)[number]

const ArrangementSchema = z.object({
  collapsed: z.array(z.string()).default([]),
  hostOrder: z.array(z.string()).default([]),
  projectSort: z.enum(projectSorts).default('name'),
  projectOrder: z.record(z.string(), z.array(z.string())).default({}),
  workspaceSort: z.enum(workspaceSorts).default('lastPrompt'),
  workspaceOrder: z.record(z.string(), z.array(z.string())).default({})
})

type Arrangement = z.output<typeof ArrangementSchema>

const EMPTY: Arrangement = {
  collapsed: [],
  hostOrder: [],
  projectSort: 'name',
  projectOrder: {},
  workspaceSort: 'lastPrompt',
  workspaceOrder: {}
}

const arrangementSettings = defineSettings({
  id: 'layout',
  scope: 'device',
  version: 1,
  schema: ArrangementSchema
})

export const collapseKey = {
  host: (serverId: string) => 'host:' + serverId,
  project: (projectKey: string) => 'project:' + projectKey,
  unassigned: (serverId: string) => 'unassigned:' + serverId
}

export const unassignedGroup = (serverId: string) => 'unassigned:' + serverId

export function applyOrder<T>(
  items: readonly T[],
  key: (item: T) => string,
  order: readonly string[]
): T[] {
  const rank = new Map(order.map((value, index) => [value, index]))
  return items
    .map((item, index) => ({ item, index, rank: rank.get(key(item)) ?? order.length }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ item }) => item)
}

function move(
  visible: readonly string[],
  from: number,
  to: number,
  stored: readonly string[]
): string[] {
  const next = [...visible]
  next.splice(to, 0, ...next.splice(from, 1))
  // 오프라인 호스트의 프로젝트처럼 지금 목록에 없는 항목의 자리를 지우지 않는다.
  return [...next, ...stored.filter((value) => !visible.includes(value))]
}

export function useArrangement() {
  const settings = useSettings(arrangementSettings)
  const [draft, setDraft] = useState<Arrangement | null>(null)
  const [failed, setFailed] = useState(false)
  const usedRevision = useRef<string | null>(null)
  const stored = settings.status === 'ready' ? settings.values : EMPTY
  const revision =
    settings.status === 'ready' || settings.status === 'invalid' ? settings.revision : null
  const arrangement = draft ?? stored

  useEffect(() => {
    if (!draft || revision === null || failed) return
    if (JSON.stringify(draft) === JSON.stringify(stored)) {
      setDraft(null)
      return
    }
    // save()는 새 revision을 돌려주지 않는다. 직전 저장의 revision이 화면 상태에 반영된 뒤에
    // 다음 값을 저장해야 오래된 revision으로 저장해서 conflict가 나지 않는다.
    if (usedRevision.current === revision) return
    usedRevision.current = revision
    void settings.save(draft, revision).then((ok) => {
      if (!ok) setFailed(true)
    })
  })

  function update(change: (current: Arrangement) => Arrangement) {
    // 읽기 전에 바꾸면 기본값 위에 쌓은 값으로 저장된 배치를 덮어쓴다.
    if (revision === null) return
    setDraft((current) => change(current ?? stored))
  }

  return {
    failure:
      settings.status === 'error'
        ? '사이드바 배치를 불러오지 못했습니다.'
        : failed
          ? '사이드바 배치를 저장하지 못했습니다.'
          : null,
    async retry() {
      await settings.reload()
      usedRevision.current = null
      setFailed(false)
    },
    isCollapsed: (key: string) => arrangement.collapsed.includes(key),
    toggle(key: string) {
      update((current) => ({
        ...current,
        collapsed: current.collapsed.includes(key)
          ? current.collapsed.filter((value) => value !== key)
          : [...current.collapsed, key]
      }))
    },
    hostOrder: arrangement.hostOrder,
    projectSort: arrangement.projectSort,
    workspaceSort: arrangement.workspaceSort,
    projectOrder: (serverId: string) => arrangement.projectOrder[serverId] ?? [],
    workspaceOrder: (group: string) => arrangement.workspaceOrder[group] ?? [],
    setProjectSort(projectSort: ProjectSort) {
      update((current) => ({ ...current, projectSort }))
    },
    setWorkspaceSort(workspaceSort: WorkspaceSort) {
      update((current) => ({ ...current, workspaceSort }))
    },
    moveHost(visible: readonly string[], from: number, to: number) {
      update((current) => ({ ...current, hostOrder: move(visible, from, to, current.hostOrder) }))
    },
    moveProject(serverId: string, visible: readonly string[], from: number, to: number) {
      update((current) => ({
        ...current,
        projectSort: 'manual',
        projectOrder: {
          ...current.projectOrder,
          [serverId]: move(visible, from, to, current.projectOrder[serverId] ?? [])
        }
      }))
    },
    moveWorkspace(group: string, visible: readonly string[], from: number, to: number) {
      update((current) => ({
        ...current,
        workspaceSort: 'manual',
        workspaceOrder: {
          ...current.workspaceOrder,
          [group]: move(visible, from, to, current.workspaceOrder[group] ?? [])
        }
      }))
    }
  }
}

export type ArrangementState = ReturnType<typeof useArrangement>
