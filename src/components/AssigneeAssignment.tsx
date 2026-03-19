import { useState, useMemo, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useApp } from '../context/AppContext'
import { gatewayApi, parseArray } from '../api'
import { Search, X, RefreshCw, Loader2, ChevronDown, ChevronUp } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from './ui/dialog'

interface CCUser {
  id: string
  name: string
  isTeam?: boolean
  teamName?: string
  memberCount?: number
}

interface UserItem {
  id: string
  name: string
  email: string
  department: string
}

/** 이메일·회사 모두 작성된 케이스마트피아 유저만 참조자 선택 대상 */
const COMPANY_FILTER = '케이스마트피아'

function parseUserList(data: unknown): UserItem[] {
  const raw = parseArray<{ userSid?: number; userId?: string; userName?: string; company?: string; position?: string; email?: string }>(data)
  return raw
    .filter((u) => u.userId || u.userSid != null)
    .filter((u) => {
      const company = String(u.company ?? '').replace(/^-$/, '').trim()
      const email = String(u.email ?? '').replace(/^-$/, '').trim()
      const hasCompany = company.includes(COMPANY_FILTER)
      const hasEmail = email.length > 0
      return hasCompany && hasEmail
    })
    .map((u) => ({
      id: String(u.userId ?? u.userSid ?? ''),
      name: String(u.userName ?? u.userId ?? ''),
      email: String((u.email ?? '').replace(/^-$/, '')),
      department: String((u.company ?? '').replace(/^-$/, '')),
    }))
}

interface AssigneeAssignmentProps {
  currentCC: Array<{ id: string; name: string }>
  onAssignmentChange: (cc: Array<{ id: string; name: string }>) => void
  isOpen: boolean
  onClose: () => void
}

export function AssigneeAssignment({
  currentCC,
  onAssignmentChange,
  isOpen,
  onClose,
}: AssigneeAssignmentProps) {
  const { users: contextUsers } = useApp()

  const { data: apiUserList = [], isLoading: isUsersLoading } = useQuery({
    queryKey: ['gateway', 'userList', 'assignee'],
    queryFn: async () => {
      const res = await gatewayApi.getUserList({ size: 1000 })
      return parseUserList(res.data)
    },
    enabled: isOpen,
    staleTime: 5 * 60 * 1000,
  })

  const users: UserItem[] = useMemo(() => {
    if (apiUserList.length > 0) return apiUserList
    return contextUsers.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email || '',
      department: u.department || '',
    }))
  }, [apiUserList, contextUsers])

  const [selectedCC, setSelectedCC] = useState<CCUser[]>(() =>
    currentCC.map(cc => ({ id: cc.id, name: cc.name }))
  )
  const [selectedTeams, setSelectedTeams] = useState<Set<string>>(new Set())
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTab, setActiveTab] = useState<'개인' | '조직'>('개인')
  const [selectedTeam, setSelectedTeam] = useState<string | null>(null)
  const [teamListExpanded, setTeamListExpanded] = useState(true)

  useEffect(() => {
    if (isOpen) {
      setSelectedCC(currentCC.map(cc => ({ id: cc.id, name: cc.name })))
      setSelectedTeams(new Set())
      setSearchQuery('')
      setSelectedTeam(null)
      setTeamListExpanded(true)
    }
  }, [isOpen, currentCC])

  const teams = useMemo(() => {
    const teamSet = new Set<string>()
    users.forEach(user => {
      if (user.department) teamSet.add(user.department)
    })
    return Array.from(teamSet).sort()
  }, [users])

  const getTeamMembers = (teamName: string) =>
    users.filter(user => user.department === teamName)

  const teamMembers = useMemo(() => {
    if (!selectedTeam) return []
    return getTeamMembers(selectedTeam)
  }, [selectedTeam, users])

  const filteredUsers = useMemo(() => {
    if (!searchQuery) return users
    const query = searchQuery.toLowerCase()
    return users.filter(user =>
      user.name.toLowerCase().includes(query) ||
      user.email.toLowerCase().includes(query) ||
      user.department?.toLowerCase().includes(query)
    )
  }, [users, searchQuery])

  const totalSelectedCount = useMemo(() => {
    return selectedCC.reduce((sum, cc) => sum + (cc.isTeam && cc.memberCount ? cc.memberCount : 1), 0)
  }, [selectedCC])

  const handleAddCCUser = (userId: string) => {
    const user = users.find(u => u.id === userId)
    if (user && !selectedCC.find(cc => cc.id === userId && !cc.isTeam)) {
      setSelectedCC(prev => [...prev, { id: user.id, name: user.name }])
    }
  }

  const handleAddTeam = (teamName: string) => {
    const members = getTeamMembers(teamName)
    if (members.length === 0) return
    if (selectedCC.find(cc => cc.isTeam && cc.teamName === teamName)) return
    setSelectedCC(prev => [...prev, {
      id: `team-${teamName}`,
      name: teamName,
      isTeam: true,
      teamName,
      memberCount: members.length,
    }])
    setSelectedTeams(prev => new Set([...prev, teamName]))
  }

  const handleRemoveCC = (ccId: string) => {
    const cc = selectedCC.find(c => c.id === ccId)
    if (cc?.isTeam && cc.teamName) {
      setSelectedTeams(prev => {
        const next = new Set(prev)
        next.delete(cc.teamName!)
        return next
      })
    }
    setSelectedCC(prev => prev.filter(c => c.id !== ccId))
  }

  const handleSave = () => {
    const finalCC: Array<{ id: string; name: string }> = []
    selectedCC.forEach(cc => {
      if (cc.isTeam && cc.teamName) {
        getTeamMembers(cc.teamName).forEach(member => {
          if (!finalCC.find(c => c.id === member.id)) {
            finalCC.push({ id: member.id, name: member.name })
          }
        })
      } else {
        if (!finalCC.find(c => c.id === cc.id)) {
          finalCC.push({ id: cc.id, name: cc.name })
        }
      }
    })
    onAssignmentChange(finalCC)
    onClose()
  }

  const handleCancel = () => {
    setSelectedCC(currentCC.map(cc => ({ id: cc.id, name: cc.name })))
    setSelectedTeams(new Set())
    setSearchQuery('')
    setSelectedTeam(null)
    onClose()
  }

  const handleRefresh = () => {
    setSelectedCC(currentCC.map(cc => ({ id: cc.id, name: cc.name })))
    setSelectedTeams(new Set())
    setSearchQuery('')
    setSelectedTeam(null)
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-[95vw] md:max-w-5xl w-full h-[90vh] md:h-[80vh] flex flex-col gap-0 p-0 z-[10010]" hideClose>
        <DialogHeader className="px-4 md:px-6 pt-4 md:pt-6 pb-2 border-b shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <DialogTitle className="text-lg md:text-xl font-semibold">참조자 선택</DialogTitle>
              <DialogDescription className="mt-0.5 text-xs md:text-sm text-gray-600 hidden sm:block">
                사용자 목록에서 참조자를 선택하세요. 검색으로 빠르게 찾을 수 있습니다.
                <br />
                참조자에게는 이슈 생성 시 이메일이 발송됩니다.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="text-sm text-gray-600">선택 {totalSelectedCount}</span>
              <button
                onClick={handleRefresh}
                className="p-2 md:p-1 hover:bg-gray-100 rounded transition-colors touch-manipulation"
                title="초기화"
                aria-label="초기화"
              >
                <RefreshCw className="w-4 h-4 text-gray-600" />
              </button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0">
          {/* 왼쪽 패널 */}
          <div className="w-full md:w-1/2 md:border-r flex flex-col min-h-0">
            {/* 탭 */}
            <div className="flex border-b shrink-0">
              {(['개인', '조직'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 px-4 py-2 text-sm font-medium touch-manipulation ${
                    activeTab === tab
                      ? 'border-b-2 border-blue-600 text-blue-600'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* 검색 바 */}
            <div className="p-3 md:p-4 border-b shrink-0">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="이름, 메일 주소, 부서로 검색"
                  className="w-full pl-10 pr-4 py-3 md:py-2 text-base md:text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* 콘텐츠 영역 */}
            <div className="flex-1 overflow-y-auto min-h-0">
              {isUsersLoading ? (
                <div className="flex items-center justify-center h-48">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                </div>
              ) : activeTab === '조직' ? (
                <div className="flex flex-col md:flex-row h-full min-h-0 overflow-hidden">
                  {/* 팀 목록 (접기/펼치기) */}
                  <div className={`shrink-0 border-b md:border-b-0 md:border-r border-gray-200 flex flex-col ${teamListExpanded ? 'md:w-1/3' : 'md:w-12'}`}>
                    <button
                      type="button"
                      onClick={() => setTeamListExpanded(!teamListExpanded)}
                      className={`w-full flex items-center gap-2 px-3 py-3 md:py-2.5 text-left hover:bg-gray-50 touch-manipulation min-h-[44px] md:min-h-0 ${teamListExpanded ? 'justify-between' : 'justify-center md:px-2'}`}
                      title={teamListExpanded ? '팀 목록 접기' : '팀 목록 펼치기'}
                    >
                      <span className={`text-sm font-medium text-gray-700 truncate ${!teamListExpanded ? 'hidden' : ''}`}>
                        {selectedTeam ? `${selectedTeam} (${teamMembers.length}명)` : `팀 목록 (${teams.length}개)`}
                      </span>
                      <span className="flex-shrink-0">
                        {teamListExpanded ? (
                          <ChevronUp className="w-4 h-4 text-gray-500" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-gray-500" />
                        )}
                      </span>
                    </button>
                    {teamListExpanded && (
                      <div className="p-3 md:p-4 pt-0 md:pt-0 overflow-y-auto max-h-[45vh] md:max-h-[calc(100%-44px)] min-h-0">
                        <div className="flex flex-col gap-1">
                          {teams.map(team => (
                            <button
                              key={team}
                              onClick={() => setSelectedTeam(team)}
                              className={`text-left px-3 py-2.5 md:py-2 rounded text-sm touch-manipulation ${
                                selectedTeam === team
                                  ? 'bg-gray-100 text-blue-600 font-medium'
                                  : 'hover:bg-gray-50 text-gray-700'
                              }`}
                            >
                              {team}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 선택된 팀의 멤버 목록 */}
                  <div className="flex-1 p-3 md:p-4 overflow-y-auto min-h-0">
                    {selectedTeam ? (
                      <>
                        <div className="mb-4 pb-4 border-b">
                          <label className="flex items-center space-x-2 cursor-pointer min-h-[44px] py-2 touch-manipulation">
                            <input
                              type="checkbox"
                              checked={selectedTeams.has(selectedTeam)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  handleAddTeam(selectedTeam)
                                } else {
                                  const teamCC = selectedCC.find(cc => cc.isTeam && cc.teamName === selectedTeam)
                                  if (teamCC) handleRemoveCC(teamCC.id)
                                }
                              }}
                              className="w-5 h-5 md:w-4 md:h-4 text-blue-600 rounded focus:ring-blue-500 flex-shrink-0"
                            />
                            <span className="font-medium">
                              {selectedTeam} ({teamMembers.length}명)
                            </span>
                          </label>
                        </div>
                        <div className="space-y-1">
                          {teamMembers.map(member => (
                            <label
                              key={member.id}
                              className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-3 md:p-2 rounded min-h-[44px] md:min-h-0 touch-manipulation"
                            >
                              <input
                                type="checkbox"
                                checked={selectedCC.some(cc => cc.id === member.id && !cc.isTeam)}
                                onChange={(e) => {
                                  if (e.target.checked) handleAddCCUser(member.id)
                                  else handleRemoveCC(member.id)
                                }}
                                className="w-5 h-5 md:w-4 md:h-4 text-blue-600 rounded focus:ring-blue-500 flex-shrink-0"
                              />
                              <div className="flex-1">
                                <div className="text-sm font-medium">{member.name}</div>
                                <div className="text-xs text-gray-500">
                                  {member.email} · {member.department}
                                </div>
                              </div>
                            </label>
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="text-center text-gray-400 py-8">
                        {teamListExpanded ? '왼쪽에서 팀을 선택하세요' : '팀 목록을 펼쳐 팀을 선택하세요'}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-3 md:p-4">
                  {filteredUsers.length === 0 ? (
                    <div className="text-center text-gray-400 py-8">사용자 목록이 없습니다</div>
                  ) : (
                    <div className="space-y-1">
                      {filteredUsers.map(user => (
                        <label
                          key={user.id}
                          className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-3 md:p-2 rounded min-h-[44px] md:min-h-0 touch-manipulation"
                        >
                          <input
                            type="checkbox"
                            checked={selectedCC.some(cc => cc.id === user.id && !cc.isTeam)}
                            onChange={(e) => {
                              if (e.target.checked) handleAddCCUser(user.id)
                              else handleRemoveCC(user.id)
                            }}
                            className="w-5 h-5 md:w-4 md:h-4 text-blue-600 rounded focus:ring-blue-500 flex-shrink-0"
                          />
                          <div className="flex-1">
                            <div className="text-sm font-medium">{user.name}</div>
                            <div className="text-xs text-gray-500">
                              {user.email} · {user.department}
                            </div>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 오른쪽 패널 - 선택된 참조자 (데스크탑만) */}
          <div className="hidden md:flex w-1/2 flex-col min-h-0 border-l-2 border-l-blue-200 border-gray-200 bg-blue-50/70">
            <div className="flex-1 p-3 md:p-4 overflow-y-auto min-h-0">
              <h3 className="text-base font-bold text-gray-900 mb-3 flex items-center gap-2 sticky top-0 bg-blue-50/95 py-1 -mt-1 z-10">
                <span>선택된 참조자</span>
                {selectedCC.length > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[1.75rem] h-6 px-2 rounded-full bg-blue-600 text-white text-sm font-bold">
                    {selectedCC.length}
                  </span>
                )}
              </h3>
              {selectedCC.length > 0 ? (
                <div className="space-y-2">
                  {selectedCC.map(cc => (
                    <div
                      key={cc.id}
                      className="bg-white border-l-4 border-l-blue-500 border border-gray-200 rounded-r-lg p-3 flex items-center justify-between shadow-md"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-base font-bold text-gray-900 break-words">
                          {cc.isTeam ? `#${cc.teamName}` : cc.name}
                        </div>
                        {!cc.isTeam && (
                          <div className="text-sm text-gray-600 mt-0.5 break-all">
                            {users.find(u => u.id === cc.id)?.email}
                          </div>
                        )}
                      </div>
                      <button
                        onClick={() => handleRemoveCC(cc.id)}
                        className="p-2 md:p-1 hover:bg-red-50 hover:text-red-600 rounded touch-manipulation flex-shrink-0 transition-colors"
                        aria-label="제거"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-gray-500 py-8 text-center bg-white rounded-lg border-2 border-dashed border-blue-200">
                  참조자가 없습니다
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 푸터 버튼 (모바일/데스크탑 공통) */}
        <div className="border-t p-3 md:p-4 flex flex-col-reverse sm:flex-row justify-end gap-2 sm:gap-0 sm:space-x-2 shrink-0 bg-white">
          <button
            onClick={handleCancel}
            className="w-full sm:w-auto px-4 py-3 sm:py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 touch-manipulation"
          >
            취소
          </button>
          <button
            onClick={handleSave}
            className="w-full sm:w-auto px-4 py-3 sm:py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 touch-manipulation"
          >
            저장
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
