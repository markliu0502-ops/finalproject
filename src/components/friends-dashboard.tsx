"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SocialAvatar } from "@/components/social-avatar";

type AvatarStyle = "sage" | "olive" | "clay" | "sky";
type Person = {
  userId: string;
  displayName: string | null;
  avatarStyle: AvatarStyle;
  friendshipId: string | null;
  status: string;
  createdAt: string;
};
type SearchPerson = {
  userId: string;
  displayName: string | null;
  avatarStyle: AvatarStyle;
  relationshipState: string;
};
type Dashboard = {
  profile: {
    userId: string;
    displayName: string | null;
    avatarStyle: AvatarStyle;
  };
  friends: Person[];
  incoming: Person[];
  outgoing: Person[];
  blocked: Person[];
};

const avatarOptions: { value: AvatarStyle; label: string }[] = [
  { value: "sage", label: "세이지" },
  { value: "olive", label: "올리브" },
  { value: "clay", label: "클레이" },
  { value: "sky", label: "하늘" },
];

async function readError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error;
  }
  return "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}

export function FriendsDashboard() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [avatarStyle, setAvatarStyle] = useState<AvatarStyle>("sage");
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchPerson[]>([]);
  const [searching, setSearching] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [workingId, setWorkingId] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    const response = await fetch("/api/friends", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(await readError(response));
    }
    return (await response.json()) as Dashboard;
  }, []);

  function applyDashboard(data: Dashboard) {
      setDashboard(data);
      setDisplayName(data.profile.displayName ?? "");
      setAvatarStyle(data.profile.avatarStyle);
  }

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      applyDashboard(await fetchDashboard());
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "친구 정보를 불러오지 못했습니다.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchDashboard]);

  useEffect(() => {
    let active = true;
    void fetchDashboard()
      .then((data) => {
        if (active) {
          applyDashboard(data);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "친구 정보를 불러오지 못했습니다.",
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [fetchDashboard]);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSavingProfile(true);
    try {
      const response = await fetch("/api/profile/social", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, avatarStyle }),
      });
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      setNotice("프로필을 저장했어요.");
      await loadDashboard();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "프로필을 저장하지 못했습니다.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function searchUsers(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSearching(true);
    try {
      const response = await fetch(
        `/api/friends/search?q=${encodeURIComponent(query.trim())}`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      const data = (await response.json()) as { users: SearchPerson[] };
      setSearchResults(data.users);
      if (data.users.length === 0) {
        setNotice("일치하는 사용자를 찾지 못했어요.");
      }
    } catch (searchError) {
      setError(
        searchError instanceof Error ? searchError.message : "사용자를 검색하지 못했습니다.",
      );
    } finally {
      setSearching(false);
    }
  }

  async function mutate(
    id: string,
    action: () => Promise<Response>,
    successMessage: string,
  ) {
    setError(null);
    setNotice(null);
    setWorkingId(id);
    try {
      const response = await action();
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      setNotice(successMessage);
      setSearchResults([]);
      await loadDashboard();
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "요청을 처리하지 못했습니다.",
      );
    } finally {
      setWorkingId(null);
    }
  }

  async function requestFriend(userId: string) {
    await mutate(
      userId,
      () =>
        fetch("/api/friends/requests", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetUserId: userId }),
        }),
      "친구 요청을 보냈어요.",
    );
  }

  async function respond(friendshipId: string, decision: "accept" | "reject") {
    await mutate(
      friendshipId,
      () =>
        fetch(`/api/friends/requests/${friendshipId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        }),
      decision === "accept" ? "친구 요청을 수락했어요." : "친구 요청을 거절했어요.",
    );
  }

  async function removeFriend(userId: string) {
    await mutate(
      userId,
      () => fetch(`/api/friends/${userId}`, { method: "DELETE" }),
      "친구를 삭제했어요.",
    );
  }

  async function blockUser(userId: string) {
    await mutate(
      userId,
      () => fetch(`/api/blocks/${userId}`, { method: "POST" }),
      "사용자를 차단했어요.",
    );
  }

  async function unblockUser(userId: string) {
    await mutate(
      userId,
      () => fetch(`/api/blocks/${userId}`, { method: "DELETE" }),
      "차단을 해제했어요.",
    );
  }

  const displayNameFor = (person: { displayName: string | null }) =>
    person.displayName || "닉네임 미설정";

  function PersonRow({
    person,
    actions,
  }: {
    person: Person | SearchPerson;
    actions: React.ReactNode;
  }) {
    return (
      <li className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E9E6DC] py-4 first:border-t-0">
        <div className="flex min-w-0 items-center gap-3">
          <SocialAvatar avatarStyle={person.avatarStyle} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[#35483E]">
              {displayNameFor(person)}
            </p>
            <p className="mt-1 truncate font-mono text-[10px] text-[#929187]">
              {person.userId}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </li>
    );
  }

  const primaryButton =
    "rounded-full bg-[#35483E] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#2C3D33] disabled:cursor-not-allowed disabled:opacity-50";
  const secondaryButton =
    "rounded-full border border-[#DAD8CC] px-4 py-2 text-xs text-[#566353] transition hover:bg-[#F0EFE8] disabled:cursor-not-allowed disabled:opacity-50";

  if (loading) {
    return (
      <div className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-8 text-sm text-[#77796F]">
        친구 공간을 불러오고 있어요…
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-8">
        <p className="text-sm leading-6 text-[#77796F]">
          {error ?? "친구 기능을 사용하려면 로그인해 주세요."}
        </p>
        <Link className={`${primaryButton} mt-5 inline-flex`} href="/login">
          로그인하기
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error ? (
        <p className="rounded-2xl bg-[#F5E7E1] px-4 py-3 text-sm text-[#914B3D]" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-2xl bg-[#E8EEE4] px-4 py-3 text-sm text-[#50644F]" role="status">
          {notice}
        </p>
      ) : null}

      <section className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-5 sm:p-7">
        <div className="flex items-center gap-4">
          <SocialAvatar avatarStyle={avatarStyle} size="md" />
          <div>
            <h2 className="text-lg font-medium text-[#35483E]">내 친구 프로필</h2>
            <p className="mt-1 text-xs leading-5 text-[#85867E]">
              닉네임 또는 사용자 ID로 찾을 수 있어요. 이메일은 검색되지 않아요.
            </p>
          </div>
        </div>
        <form className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto]" onSubmit={saveProfile}>
          <label className="grid gap-1.5 text-xs text-[#687A67]">
            닉네임
            <input
              autoComplete="nickname"
              className="min-h-11 rounded-xl border border-[#DAD8CC] bg-white px-3 text-sm text-[#35483E] outline-none focus:border-[#71816C] focus:ring-2 focus:ring-[#71816C]/15"
              maxLength={30}
              minLength={2}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="2~30자"
              required
              value={displayName}
            />
          </label>
          <label className="grid gap-1.5 text-xs text-[#687A67]">
            캐릭터 색
            <select
              className="min-h-11 rounded-xl border border-[#DAD8CC] bg-white px-3 text-sm text-[#35483E] outline-none focus:border-[#71816C]"
              onChange={(event) => setAvatarStyle(event.target.value as AvatarStyle)}
              value={avatarStyle}
            >
              {avatarOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <button className={`${primaryButton} sm:col-span-2 sm:justify-self-end`} disabled={savingProfile}>
            {savingProfile ? "저장 중…" : "프로필 저장"}
          </button>
        </form>
      </section>

      <section className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-5 sm:p-7">
        <h2 className="text-lg font-medium text-[#35483E]">친구 찾기</h2>
        <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={searchUsers}>
          <input
            className="min-h-11 flex-1 rounded-xl border border-[#DAD8CC] bg-white px-3 text-sm text-[#35483E] outline-none focus:border-[#71816C] focus:ring-2 focus:ring-[#71816C]/15"
            maxLength={80}
            minLength={2}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="닉네임 또는 사용자 ID"
            required
            value={query}
          />
          <button className={primaryButton} disabled={searching}>
            {searching ? "검색 중…" : "검색"}
          </button>
        </form>
        {searchResults.length ? (
          <ul className="mt-4">
            {searchResults.map((person) => (
              <PersonRow
                key={person.userId}
                person={person}
                actions={
                  <>
                    {person.relationshipState === "accepted" ? (
                      <Link className={secondaryButton} href={`/friends/${person.userId}`}>
                        프로필
                      </Link>
                    ) : person.relationshipState === "incoming" ? (
                      <span className="text-xs text-[#85867E]">받은 요청에서 확인</span>
                    ) : person.relationshipState === "outgoing" ? (
                      <span className="text-xs text-[#85867E]">요청 대기 중</span>
                    ) : person.relationshipState === "rejected_by_them" ? (
                      <span className="text-xs text-[#85867E]">요청을 수락하지 않았어요</span>
                    ) : (
                      <button
                        className={primaryButton}
                        disabled={workingId === person.userId}
                        onClick={() => void requestFriend(person.userId)}
                        type="button"
                      >
                        친구 요청
                      </button>
                    )}
                    <button
                      className="rounded-full border border-[#E2C8BE] px-4 py-2 text-xs text-[#914B3D] hover:bg-[#F5E7E1] disabled:opacity-50"
                      disabled={workingId === person.userId}
                      onClick={() => void blockUser(person.userId)}
                      type="button"
                    >
                      차단
                    </button>
                  </>
                }
              />
            ))}
          </ul>
        ) : null}
      </section>

      <section className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-5 sm:p-7">
        <h2 className="text-lg font-medium text-[#35483E]">
          받은 요청 <span className="text-sm text-[#8B8B82]">({dashboard.incoming.length})</span>
        </h2>
        {dashboard.incoming.length ? (
          <ul className="mt-3">
            {dashboard.incoming.map((person) => (
              <PersonRow
                key={person.friendshipId}
                person={person}
                actions={
                  <>
                    <button
                      className={primaryButton}
                      disabled={workingId === person.friendshipId}
                      onClick={() =>
                        person.friendshipId && void respond(person.friendshipId, "accept")
                      }
                      type="button"
                    >
                      수락
                    </button>
                    <button
                      className={secondaryButton}
                      disabled={workingId === person.friendshipId}
                      onClick={() =>
                        person.friendshipId && void respond(person.friendshipId, "reject")
                      }
                      type="button"
                    >
                      거절
                    </button>
                  </>
                }
              />
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-[#85867E]">새로 받은 친구 요청이 없어요.</p>
        )}
      </section>

      <section className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-5 sm:p-7">
        <h2 className="text-lg font-medium text-[#35483E]">
          친구 <span className="text-sm text-[#8B8B82]">({dashboard.friends.length})</span>
        </h2>
        {dashboard.friends.length ? (
          <ul className="mt-3">
            {dashboard.friends.map((person) => (
              <PersonRow
                key={person.userId}
                person={person}
                actions={
                  <>
                    <Link className={secondaryButton} href={`/friends/${person.userId}`}>
                      프로필
                    </Link>
                    <button
                      className={secondaryButton}
                      disabled={workingId === person.userId}
                      onClick={() => void removeFriend(person.userId)}
                      type="button"
                    >
                      삭제
                    </button>
                    <button
                      className="rounded-full border border-[#E2C8BE] px-4 py-2 text-xs text-[#914B3D] hover:bg-[#F5E7E1] disabled:opacity-50"
                      disabled={workingId === person.userId}
                      onClick={() => void blockUser(person.userId)}
                      type="button"
                    >
                      차단
                    </button>
                  </>
                }
              />
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-[#85867E]">아직 등록된 친구가 없어요.</p>
        )}
      </section>

      {dashboard.outgoing.length ? (
        <section className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-5 sm:p-7">
          <h2 className="text-lg font-medium text-[#35483E]">보낸 요청</h2>
          <ul className="mt-3">
            {dashboard.outgoing.map((person) => (
              <PersonRow
                key={person.friendshipId}
                person={person}
                actions={<span className="text-xs text-[#85867E]">수락 대기 중</span>}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {dashboard.blocked.length ? (
        <section className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-5 sm:p-7">
          <h2 className="text-lg font-medium text-[#35483E]">차단한 사용자</h2>
          <ul className="mt-3">
            {dashboard.blocked.map((person) => (
              <PersonRow
                key={person.userId}
                person={person}
                actions={
                  <button
                    className={secondaryButton}
                    disabled={workingId === person.userId}
                    onClick={() => void unblockUser(person.userId)}
                    type="button"
                  >
                    차단 해제
                  </button>
                }
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
