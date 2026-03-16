import { useState, useMemo, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useApp } from '../context/AppContext'
import { gatewayApi, parseArray } from '../api'
import { Search, X, RefreshCw, Loader2 } from 'lucide-react'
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

function parseUserList(data: unknown): UserItem[] {
  const raw = parseArray<{ userSid?: number; userId?: string; userName?: string; company?: string; position?: string; email?: string }>(data)
  return raw
    .filter((u) => u.userId || u.userSid != null)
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

  useEffect(() => {
    if (isOpen) {
      setSelectedCC(currentCC.map(cc => ({ id: cc.id, name: cc.name })))
      setSelectedTeams(new Set())
      setSearchQuery('')
      setSelectedTeam(null)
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
      <DialogContent className="max-w-5xl w-full h-[80vh] flex flex-col p-0 z-[10010]" hideClose>
        <DialogHeader className="px-6 pt-6 pb-4 border-b">
          <div className="flex items-center justify-between">
            <div>
              <DialogTitle className="text-xl font-semibold">참조자 선택</DialogTitle>
              <DialogDescription className="mt-1 text-sm text-gray-600">
                사용자 목록에서 참조자를 선택하세요. 검색으로 빠르게 찾을 수 있습니다.
                <br />
                참조자에게는 이슈 생성 시 이메일이 발송됩니다.
              </DialogDescription>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">선택 {totalSelectedCount}</span>
              <button
                onClick={handleRefresh}
                className="p-1 hover:bg-gray-100 rounded transition-colors"
                title="초기화"
              >
                <RefreshCw className="w-4 h-4 text-gray-600" />
              </button>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 flex overflow-hidden">
          {/* 왼쪽 패널 */}
          <div className="w-1/2 border-r flex flex-col">
            {/* 탭 */}
            <div className="flex border-b">
              {(['개인', '조직'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-4 py-2 text-sm font-medium ${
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
            <div className="p-4 border-b">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="이름, 메일 주소, 부서로 검색"
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* 콘텐츠 영역 */}
            <div className="flex-1 overflow-y-auto">
              {isUsersLoading ? (
                <div className="flex items-center justify-center h-48">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                </div>
              ) : activeTab === '조직' ? (
                <div className="flex h-full">
                  {/* 팀 목록 */}
                  <div className="w-1/3 border-r p-4 overflow-y-auto">
                    <div className="space-y-1">
                      {teams.map(team => (
                        <button
                          key={team}
                          onClick={() => setSelectedTeam(team)}
                          className={`w-full text-left px-3 py-2 rounded text-sm ${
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

                  {/* 선택된 팀의 멤버 목록 */}
                  <div className="flex-1 p-4 overflow-y-auto">
                    {selectedTeam ? (
                      <>
                        <div className="mb-4 pb-4 border-b">
                          <label className="flex items-center space-x-2 cursor-pointer">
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
                              className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                            />
                            <span className="font-medium">
                              {selectedTeam} ({teamMembers.length}명)
                            </span>
                          </label>
                        </div>
                        <div className="space-y-2">
                          {teamMembers.map(member => (
                            <label
                              key={member.id}
                              className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded"
                            >
                              <input
                                type="checkbox"
                                checked={selectedCC.some(cc => cc.id === member.id && !cc.isTeam)}
                                onChange={(e) => {
                                  if (e.target.checked) handleAddCCUser(member.id)
                                  else handleRemoveCC(member.id)
                                }}
                                className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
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
                      <div className="text-center text-gray-400 py-8">왼쪽에서 팀을 선택하세요</div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-4">
                  {filteredUsers.length === 0 ? (
                    <div className="text-center text-gray-400 py-8">사용자 목록이 없습니다</div>
                  ) : (
                    <div className="space-y-2">
                      {filteredUsers.map(user => (
                        <label
                          key={user.id}
                          className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded"
                        >
                          <input
                            type="checkbox"
                            checked={selectedCC.some(cc => cc.id === user.id && !cc.isTeam)}
                            onChange={(e) => {
                              if (e.target.checked) handleAddCCUser(user.id)
                              else handleRemoveCC(user.id)
                            }}
                            className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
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

          {/* 오른쪽 패널 - 선택된 참조자 */}
          <div className="w-1/2 flex flex-col">
            <div className="flex-1 p-4 overflow-y-auto">
              <h3 className="text-sm font-medium text-gray-700 mb-2">참조 &gt;</h3>
              {selectedCC.length > 0 ? (
                <div className="space-y-2">
                  {selectedCC.map(cc => (
                    <div
                      key={cc.id}
                      className="bg-white border border-gray-200 rounded p-3 flex items-center justify-between"
                    >
                      <div>
                        <div className="text-sm font-medium">
                          {cc.isTeam ? `#${cc.teamName}` : cc.name}
                        </div>
                        {!cc.isTeam && (
                          <div className="text-xs text-gray-500">
                            {users.find(u => u.id === cc.id)?.email}
                          </div>
                        )}
                      </div>
                      <button
                        onClick={() => handleRemoveCC(cc.id)}
                        className="p-1 hover:bg-gray-100 rounded"
                      >
                        <X className="w-4 h-4 text-gray-500" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-sm text-gray-400">참조자가 없습니다</div>
              )}
            </div>

            <div className="border-t p-4 flex justify-end space-x-2">
              <button
                onClick={handleCancel}
                className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
              >
                취소
              </button>
              <button
                onClick={handleSave}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                저장
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
