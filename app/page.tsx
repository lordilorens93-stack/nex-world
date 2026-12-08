"use client";

import { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import {
  Archive,
  ArrowLeft,
  Bell,
  CheckCheck,
  ChevronDown,
  CircleHelp,
  FileText,
  Image as ImageIcon,
  Info,
  LockKeyhole,
  MessageCircle,
  MoreHorizontal,
  Paperclip,
  Phone,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Smile,
  Sparkles,
  Users,
  Video,
  X,
  Zap,
} from "lucide-react";

type Chat = {
  id: number;
  cloudId?: string;
  peerUserId?: string;
  avatarUrl?: string | null;
  name: string;
  handle: string;
  message: string;
  time: string;
  initials: string;
  color: string;
  unread: number;
  online: boolean;
  group?: boolean;
};

type Message = {
  id: string | number;
  from: "me" | "them";
  text: string;
  time: string;
};

const seedMessages: Message[] = [];

type FoundUser = {
  id: string;
  username: string;
  display_name: string;
  about: string;
  avatar_url: string | null;
};

type Friend = FoundUser & {
  friendshipId: string;
};

type FriendRequest = {
  id: string;
  sender_id: string;
  receiver_id: string;
  created_at: string;
  user: FoundUser;
};

type UserProfile = {
  name: string;
  username: string;
  about: string;
  phone: string;
  email: string;
  avatar?: string;
};

export default function Home() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState(0);
  const [filter, setFilter] = useState<
    "all" | "personal" | "groups" | "friends"
  >("all");
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiTab, setEmojiTab] = useState<"standard" | "nex">("nex");
  const [messagesByChat, setMessagesByChat] = useState<
    Record<number, Message[]>
  >({});
  const [storageReady, setStorageReady] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [mobileChat, setMobileChat] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [foundUsers, setFoundUsers] = useState<FoundUser[]>([]);
  const [userSearchLoading, setUserSearchLoading] = useState(false);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [friendsRefresh, setFriendsRefresh] = useState(0);
  const [friendActionLoading, setFriendActionLoading] = useState<string | null>(
    null,
  );

  const [notice, setNotice] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfile>({
    name: "Lordi Lorens",
    username: "lordi_lorens",
    about: "Создаю NEX WORLD. Всегда на связи.",
    phone: "",
    email: "",
    avatar: "",
  });

  const [profileEditing, setProfileEditing] = useState(false);
  const [viewedProfile, setViewedProfile] = useState<FoundUser | null>(null);
  const [viewProfileLoading, setViewProfileLoading] = useState(false);
  const [profileDraft, setProfileDraft] = useState<UserProfile>(profile);
  const [session, setSession] = useState<Session | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  const messages = messagesByChat[activeId] ?? [];

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });
    return () => subscription.unsubscribe();
  }, []);

  // Восстанавливаем состояние Push-подписки
  useEffect(() => {
    let cancelled = false;

    async function restorePushState() {
      if (
        !session?.user?.id ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window)
      ) {
        if (!cancelled) setPushEnabled(false);
        return;
      }

      try {
        const registration = await navigator.serviceWorker.ready;
        const pushSubscription =
          await registration?.pushManager.getSubscription();

        if (!pushSubscription) {
          if (!cancelled) setPushEnabled(false);
          return;
        }

        const { data, error } = await supabase
          .from("push_subscriptions")
          .select("id")
          .eq("user_id", session.user.id)
          .eq("endpoint", pushSubscription.endpoint)
          .maybeSingle();

        if (!cancelled) {
          setPushEnabled(!error && !!data);
          setNotice(
            error
              ? "Ошибка проверки Push: " + error.message
              : data
                ? "Диагностика: Push-подписка найдена для этого аккаунта."
                : "Диагностика: подписка браузера есть, но запись этого аккаунта не найдена в Supabase.",
          );
        }
      } catch (error) {
        console.error("Ошибка проверки Push:", error);
        if (!cancelled) setPushEnabled(false);
      }
    }

    void restorePushState();
    return () => {
      cancelled = true;
    };
  }, [session?.user?.id]);

  async function enablePushNotifications() {
    try {
      if (!session?.user) {
        setNotice("Сначала войдите в свой аккаунт NEX WORLD.");
        return;
      }
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setNotice("Браузер не поддерживает Push-уведомления.");
        return;
      }
      if (pushEnabled) {
        const registration = await navigator.serviceWorker.ready;
        const sub = await registration.pushManager.getSubscription();
        if (sub) {
          const { error } = await supabase
            .from("push_subscriptions")
            .delete()
            .eq("user_id", session.user.id)
            .eq("endpoint", sub.endpoint);
          if (error) throw error;
          const ok = await sub.unsubscribe();
          if (!ok)
            throw new Error("Не удалось отключить Push-подписку браузера.");
        }
        setPushEnabled(false);
        setNotice("Push-уведомления NEX WORLD выключены.");
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setNotice("Разрешите уведомления в настройках браузера.");
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      let sub = await registration.pushManager.getSubscription();
      if (!sub) {
        const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!key) throw new Error("Не найден публичный VAPID-ключ.");
        const padding = "=".repeat((4 - (key.length % 4)) % 4);
        const base64 = (key + padding).replace(/-/g, "+").replace(/_/g, "/");
        const applicationServerKey = Uint8Array.from(atob(base64), (c) =>
          c.charCodeAt(0),
        );
        sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey as BufferSource,
        });
      }
      const data = sub.toJSON();
      if (!data.keys?.p256dh || !data.keys?.auth)
        throw new Error("Не удалось получить ключи подписки.");
      const { error } = await supabase.rpc("save_push_subscription", {
        p_endpoint: sub.endpoint,
        p_p256dh: data.keys.p256dh,
        p_auth: data.keys.auth,
      });
      if (error) throw error;
      setPushEnabled(true);
      setNotice("Push-уведомления NEX WORLD успешно включены!");
    } catch (error) {
      console.error("Ошибка переключения Push:", error);
      setNotice(
        "Ошибка Push: " +
          (error instanceof Error ? error.message : JSON.stringify(error)),
      );
    }
  }
  useEffect(() => {
    try {
      const savedProfile = localStorage.getItem("nex-world-profile-v1");
      if (savedProfile) setProfile({ ...profile, ...JSON.parse(savedProfile) });
    } catch (error) {
      console.error("Не удалось загрузить историю NEX WORLD:", error);
    }
    setStorageReady(true);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
    } catch (error) {
      console.error("Не удалось сохранить историю NEX WORLD:", error);
    }
  }, [chats, messagesByChat, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    try {
      localStorage.setItem("nex-world-profile-v1", JSON.stringify(profile));
    } catch (error) {
      console.error("Не удалось сохранить профиль NEX WORLD:", error);
    }
  }, [profile, storageReady]);

  useEffect(() => {
    if (!session?.user || !storageReady) return;

    let cancelled = false;

    async function loadCloudProfile() {
      const { data, error } = await supabase
        .from("profiles")
        .select("username, display_name, about, avatar_url")
        .eq("id", session!.user.id)
        .maybeSingle();

      if (error) {
        console.error(
          "Ошибка загрузки профиля:",
          error.message,
          error.code,
          error.details,
          error.hint,
        );
        setNotice(
          "Ошибка профиля: " +
            error.message +
            " | Код: " +
            (error.code || "нет"),
        );
        return;
      }

      if (!data || cancelled) return;

      const { data: privateData, error: privateError } = await supabase
        .from("profile_private")
        .select("phone, email")
        .eq("user_id", session!.user.id)
        .maybeSingle();

      if (privateError) {
        console.error("Ошибка загрузки приватных данных:", privateError);
        setNotice(
          "Не удалось загрузить приватные данные: " + privateError.message,
        );
        return;
      }

      if (cancelled) return;

      const cloudProfile: UserProfile = {
        name: data.display_name || "Новый пользователь",
        username: data.username || "",
        about: data.about || "",
        phone: privateData?.phone || "",
        email: privateData?.email || session!.user.email || "",
        avatar: data.avatar_url || "",
      };

      if (!cancelled) {
        setProfile(cloudProfile);
        setProfileDraft(cloudProfile);
      }
    }

    void loadCloudProfile();

    return () => {
      cancelled = true;
    };
  }, [session?.user.id, storageReady]);

  useEffect(() => {
    let cancelled = false;

    setChats([]);
    setMessagesByChat({});
    setActiveId(0);

    if (!session?.user?.id || !storageReady) {
      return () => {
        cancelled = true;
      };
    }

    async function loadCloudChats() {
      try {
        const userId = session!.user.id;

        const { data: ownMemberships, error: ownError } = await supabase
          .from("conversation_members")
          .select("conversation_id")
          .eq("user_id", userId);

        if (ownError) throw ownError;

        const conversationIds = [
          ...new Set((ownMemberships ?? []).map((row) => row.conversation_id)),
        ];

        if (!conversationIds.length) {
          if (!cancelled) setChats([]);
          return;
        }

        const { data: members, error: membersError } = await supabase
          .from("conversation_members")
          .select("conversation_id, user_id")
          .in("conversation_id", conversationIds);

        if (membersError) throw membersError;

        const { data: conversations, error: conversationsError } =
          await supabase
            .from("conversations")
            .select("id, type, title")
            .in("id", conversationIds);

        if (conversationsError) throw conversationsError;

        const peerIds = [
          ...new Set(
            (members ?? [])
              .filter((row) => row.user_id !== userId)
              .map((row) => row.user_id),
          ),
        ];

        let profiles: Array<{
          id: string;
          username: string | null;
          display_name: string | null;
          avatar_url: string | null;
        }> = [];

        if (peerIds.length) {
          const { data, error } = await supabase
            .from("profiles")
            .select("id, username, display_name, avatar_url")
            .in("id", peerIds);

          if (error) throw error;
          profiles = data ?? [];
        }

        const { data: recentMessages, error: messagesError } = await supabase
          .from("messages")
          .select("conversation_id, content, created_at")
          .in("conversation_id", conversationIds)
          .order("created_at", { ascending: false });

        if (messagesError) throw messagesError;

        if (cancelled) return;

        const profileById = new Map(
          profiles.map((profile) => [profile.id, profile]),
        );
        const latestByConversation = new Map<
          string,
          {
            content: string;
            created_at: string;
          }
        >();

        for (const row of recentMessages ?? []) {
          if (!latestByConversation.has(row.conversation_id)) {
            latestByConversation.set(row.conversation_id, row);
          }
        }

        const colors = ["lime", "violet", "blue", "orange", "pink"];

        const loadedChats: Chat[] = (conversations ?? []).map(
          (conversation, index) => {
            const peer = (members ?? []).find(
              (member) =>
                member.conversation_id === conversation.id &&
                member.user_id !== userId,
            );
            const peerProfile = peer
              ? profileById.get(peer.user_id)
              : undefined;
            const isGroup = conversation.type === "group";
            const name = isGroup
              ? conversation.title || "Групповой чат"
              : peerProfile?.display_name ||
                peerProfile?.username ||
                "Пользователь";
            const latest = latestByConversation.get(conversation.id);

            return {
              id: index + 1,
              cloudId: conversation.id,
              peerUserId: peer?.user_id,
              avatarUrl: peerProfile?.avatar_url || null,
              name,
              handle: peerProfile?.username ? "@" + peerProfile.username : "",
              message: latest?.content || "Новый диалог",
              time: latest
                ? new Date(latest.created_at).toLocaleTimeString("ru-RU", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "",
              initials: name.slice(0, 2).toUpperCase(),
              color: colors[index % colors.length],
              unread: 0,
              online: false,
              group: isGroup,
            };
          },
        );

        loadedChats.sort((a, b) => {
          const aTime = latestByConversation.get(a.cloudId!)?.created_at || "";
          const bTime = latestByConversation.get(b.cloudId!)?.created_at || "";
          return bTime.localeCompare(aTime);
        });

        if (!cancelled) {
          setChats(loadedChats);
          setActiveId(loadedChats[0]?.id ?? 0);
        }
      } catch (error) {
        console.error("Ошибка загрузки облачных чатов:", error);
        if (!cancelled) {
          setNotice(
            "Не удалось загрузить список чатов: " +
              (error instanceof Error ? error.message : "ошибка Supabase"),
          );
        }
      }
    }

    void loadCloudChats();

    return () => {
      cancelled = true;
    };
  }, [session?.user.id, storageReady]);

  async function saveProfile() {
    if (!session?.user) {
      setNotice("Необходимо войти в аккаунт.");
      return;
    }

    const cleanUsername = profileDraft.username.trim().replace(/^@/, "");

    const { error } = await supabase.from("profiles").upsert({
      id: session.user.id,
      display_name: profileDraft.name.trim() || "Новый пользователь",
      username: cleanUsername || null,
      about: profileDraft.about,
      avatar_url: profileDraft.avatar || null,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      console.error("Ошибка сохранения профиля:", error);
      setNotice(
        error.code === "23505"
          ? "Этот никнейм уже занят. Выбери другой."
          : "Не удалось сохранить профиль: " + error.message,
      );
      return;
    }

    const { error: privateSaveError } = await supabase
      .from("profile_private")
      .upsert(
        {
          user_id: session.user.id,
          phone: profileDraft.phone,
          email: profileDraft.email,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );

    if (privateSaveError) {
      console.error("Ошибка сохранения приватных данных:", privateSaveError);
      setNotice(
        "Профиль сохранён, но приватные данные не сохранены: " +
          privateSaveError.message,
      );
      return;
    }

    const updatedProfile = {
      ...profileDraft,
      username: cleanUsername,
    };

    setProfile(updatedProfile);
    setProfileDraft(updatedProfile);
    setProfileEditing(false);
    setNotice("Профиль успешно сохранён в NEX WORLD.");
  }

  const activeChat = chats.find((chat) => chat.id === activeId) ??
    chats[0] ?? {
      id: 0,
      name: "Выберите чат",
      handle: "",
      message: "",
      time: "",
      initials: "NW",
      color: "lime",
      unread: 0,
      online: false,
    };
  // Загрузка облачной истории и получение новых сообщений
  useEffect(() => {
    if (!activeChat?.cloudId || !session?.user?.id) return;

    const conversationId = activeChat.cloudId;
    const currentChatId = activeId;
    const currentUserId = session.user.id;
    let cancelled = false;

    const channel = supabase
      .channel("messages-" + conversationId)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: "conversation_id=eq." + conversationId,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            sender_id: string;
            content: string;
            created_at: string;
          };

          const incoming: Message = {
            id: row.id,
            from: row.sender_id === currentUserId ? "me" : "them",
            text: row.content,
            time: new Date(row.created_at).toLocaleTimeString("ru-RU", {
              hour: "2-digit",
              minute: "2-digit",
            }),
          };

          setMessagesByChat((current) => {
            const existing = current[currentChatId] ?? [];
            if (existing.some((item) => item.id === incoming.id))
              return current;

            return {
              ...current,
              [currentChatId]: [...existing, incoming],
            };
          });
        },
      )
      .subscribe((status, err) => {
        console.log("[NEX WORLD Realtime]", status, err ?? "");
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("Ошибка Realtime:", err);
          setNotice("Ошибка подключения к сообщениям. Проверь интернет.");
        }
      });

    async function loadMessages() {
      const { data, error } = await supabase
        .from("messages")
        .select("id, sender_id, content, created_at")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });

      if (cancelled) return;

      if (error) {
        console.error("Ошибка загрузки истории:", error);
        setNotice("Не удалось загрузить историю переписки.");
        return;
      }

      const loaded: Message[] = (data ?? []).map((row) => ({
        id: row.id,
        from: row.sender_id === currentUserId ? "me" : "them",
        text: row.content,
        time: new Date(row.created_at).toLocaleTimeString("ru-RU", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      }));

      setMessagesByChat((current) => {
        const realtime = current[currentChatId] ?? [];
        const merged = [...loaded];

        for (const item of realtime) {
          if (!merged.some((existing) => existing.id === item.id)) {
            merged.push(item);
          }
        }

        return { ...current, [currentChatId]: merged };
      });
    }

    void loadMessages();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [activeChat?.cloudId, activeId, session?.user?.id]);

  const visibleChats = useMemo(
    () =>
      chats.filter((chat) => {
        const matchesQuery = `${chat.name} ${chat.handle} ${chat.message}`
          .toLowerCase()
          .includes(query.toLowerCase());
        const matchesFilter =
          filter === "all" || (filter === "groups" ? chat.group : !chat.group);
        return matchesQuery && matchesFilter;
      }),
    [chats, filter, query],
  );

  async function handleAuth() {
    setAuthError("");
    setAuthLoading(true);

    try {
      if (authMode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
          options: {
            data: { display_name: authEmail.split("@")[0] },
          },
        });
        if (error) throw error;
        setAuthError("Проверь почту для подтверждения регистрации.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) throw error;
      }
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : "Ошибка авторизации",
      );
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setProfileOpen(false);
      setNotice("Вы вышли из аккаунта.");
    } catch (error) {
      console.error("Ошибка выхода:", error);
      setNotice("Не удалось выйти из аккаунта. Попробуй ещё раз.");
    }
  }

  async function sendMessage() {
    const clean = message.trim();
    if (!clean) return;

    const now = new Date().toLocaleTimeString("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    });

    if (activeChat?.cloudId) {
      if (!session?.user) {
        setNotice("Необходимо войти в аккаунт.");
        return;
      }

      try {
        const { data, error } = await supabase
          .from("messages")
          .insert({
            conversation_id: activeChat.cloudId,
            sender_id: session.user.id,
            content: clean,
          })
          .select("id, sender_id, content, created_at")
          .single();

        if (error) throw error;

        const { data: currentSessionData } = await supabase.auth.getSession();
        const pushAccessToken = currentSessionData.session?.access_token;

        if (!pushAccessToken) {
          setNotice("Push: не удалось получить актуальную сессию.");
        } else {
          fetch("/api/push", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${pushAccessToken}`,
            },
            body: JSON.stringify({
              conversationId: activeChat.cloudId,
              content: clean,
            }),
          })
            .then(async (response) => {
              const result = await response.json();
              console.log("Диагностика отправки Push:", result);

              if (
                !response.ok ||
                result.failed > 0 ||
                result.subscriptions === 0
              ) {
                setNotice("Диагностика Push: " + JSON.stringify(result));
              }
            })
            .catch((pushError) => {
              console.error("Ошибка Push-уведомления:", pushError);
              setNotice("Ошибка отправки Push: " + pushError.message);
            });
        }

        const sentMessage: Message = {
          id: data.id,
          from: "me",
          text: data.content,
          time: new Date(data.created_at).toLocaleTimeString("ru-RU", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        };

        setMessagesByChat((current) => ({
          ...current,
          [activeId]: [...(current[activeId] ?? []), sentMessage],
        }));

        setChats((current) =>
          current.map((chat) =>
            chat.id === activeId
              ? { ...chat, message: clean, time: now }
              : chat,
          ),
        );

        setMessage("");
      } catch (error) {
        console.error("Ошибка отправки сообщения:", error);
        setNotice("Не удалось отправить сообщение. Попробуй ещё раз.");
      }

      return;
    }

    setMessagesByChat((current) => ({
      ...current,
      [activeId]: [
        ...(current[activeId] ?? (activeId === 1 ? seedMessages : [])),
        { id: Date.now(), from: "me", text: clean, time: now },
      ],
    }));

    setChats((current) =>
      current.map((chat) =>
        chat.id === activeId ? { ...chat, message: clean, time: now } : chat,
      ),
    );

    setMessage("");
  }

  async function openUserProfile(userId: string) {
    if (!userId) return;
    setViewProfileLoading(true);
    setViewedProfile(null);
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, display_name, about, avatar_url")
        .eq("id", userId)
        .single();
      if (error) throw error;
      setViewedProfile(data as FoundUser);
    } catch (error) {
      console.error("Ошибка загрузки профиля:", error);
      setNotice("Не удалось загрузить профиль пользователя.");
    } finally {
      setViewProfileLoading(false);
    }
  }

  async function openOrCreateDirectChat(user: FoundUser) {
    if (!session?.user) return;

    setNotice("");

    try {
      const { data: conversationId, error } = await supabase.rpc(
        "create_direct_conversation",
        { target_user_id: user.id },
      );

      if (error) throw error;
      if (!conversationId) throw new Error("Не получен ID диалога");

      const existingChat = chats.find(
        (chat) => chat.cloudId === conversationId,
      );

      if (existingChat) {
        setActiveId(existingChat.id);
      } else {
        const localId = Date.now();
        const newChat: Chat = {
          id: localId,
          cloudId: conversationId,
          peerUserId: user.id,
          name: user.display_name || user.username || "Пользователь",
          handle: "@" + (user.username || "без_ника"),
          message: "Новый диалог",
          time: "",
          initials: (user.display_name || user.username || "?")
            .slice(0, 2)
            .toUpperCase(),
          color: "lime",
          unread: 0,
          online: false,
        };

        setChats((current) => [newChat, ...current]);
        setMessagesByChat((current) => ({ ...current, [localId]: [] }));
        setActiveId(localId);
      }

      setShowNewChat(false);
      setMobileChat(true);
      setUserSearch("");
      setFoundUsers([]);
      setNotice("Облачный диалог создан.");
    } catch (error) {
      console.error("Ошибка создания диалога:", error);
      setNotice(
        error instanceof Error ? error.message : "Не удалось создать диалог.",
      );
    }
  }

  async function searchUsers() {
    const term = userSearch.trim().replace(/[,%()]/g, "");
    if (!term) {
      setFoundUsers([]);
      return;
    }

    if (!session?.user) return;

    setUserSearchLoading(true);
    setNotice("");

    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, username, display_name, about, avatar_url")
        .or(`username.ilike.%${term}%,display_name.ilike.%${term}%`)
        .neq("id", session.user.id)
        .limit(10);

      if (error) throw error;

      setFoundUsers((data ?? []) as FoundUser[]);
    } catch (error) {
      console.error("Ошибка поиска пользователей:", error);
      setNotice("Не удалось выполнить поиск. Попробуй ещё раз.");
    } finally {
      setUserSearchLoading(false);
    }
  }

  useEffect(() => {
    const term = userSearch.trim();

    if (!term || !session?.user) {
      setFoundUsers([]);
      return;
    }

    const timer = setTimeout(() => {
      void searchUsers();
    }, 350);

    return () => clearTimeout(timer);
  }, [userSearch, session?.user?.id]);

  useEffect(() => {
    let cancelled = false;
    const userId = session?.user?.id;

    setFriends([]);
    setIncomingRequests([]);
    setOutgoingRequests([]);

    if (!userId) {
      setFriendsLoading(false);
      return;
    }

    async function loadFriendData() {
      setFriendsLoading(true);

      try {
        const [friendshipsResult, requestsResult] = await Promise.all([
          supabase
            .from("friendships")
            .select("id, user_low, user_high")
            .or(`user_low.eq.${userId},user_high.eq.${userId}`),
          supabase
            .from("friend_requests")
            .select("id, sender_id, receiver_id, created_at")
            .eq("status", "pending")
            .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`),
        ]);

        if (friendshipsResult.error) throw friendshipsResult.error;
        if (requestsResult.error) throw requestsResult.error;

        const friendshipRows = friendshipsResult.data ?? [];
        const requestRows = requestsResult.data ?? [];
        const otherIds = [
          ...new Set([
            ...friendshipRows.map((row) =>
              row.user_low === userId ? row.user_high : row.user_low,
            ),
            ...requestRows.map((row) =>
              row.sender_id === userId ? row.receiver_id : row.sender_id,
            ),
          ]),
        ];

        let profiles: FoundUser[] = [];
        if (otherIds.length) {
          const { data, error } = await supabase
            .from("profiles")
            .select("id, username, display_name, about, avatar_url")
            .in("id", otherIds);

          if (error) throw error;
          profiles = (data ?? []) as FoundUser[];
        }

        const profileMap = new Map(profiles.map((user) => [user.id, user]));

        const nextFriends = friendshipRows.flatMap((row) => {
          const otherId =
            row.user_low === userId ? row.user_high : row.user_low;
          const user = profileMap.get(otherId);
          return user ? [{ ...user, friendshipId: row.id }] : [];
        });

        const nextRequests = requestRows.flatMap((row) => {
          const otherId =
            row.sender_id === userId ? row.receiver_id : row.sender_id;
          const user = profileMap.get(otherId);
          return user ? [{ ...row, user }] : [];
        });

        if (!cancelled) {
          setFriends(nextFriends);
          setIncomingRequests(
            nextRequests.filter((row) => row.receiver_id === userId),
          );
          setOutgoingRequests(
            nextRequests.filter((row) => row.sender_id === userId),
          );
        }
      } catch (error) {
        console.error("Ошибка загрузки друзей:", error);
        if (!cancelled) setNotice("Не удалось загрузить друзей и заявки.");
      } finally {
        if (!cancelled) setFriendsLoading(false);
      }
    }

    void loadFriendData();

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id, friendsRefresh]);

  async function sendFriendRequest(user: FoundUser) {
    if (!session?.user?.id) return;
    setFriendActionLoading(user.id);
    setNotice("");

    try {
      const { error } = await supabase.rpc("send_friend_request", {
        target_user_id: user.id,
      });
      if (error) throw error;
      setNotice(
        "Заявка отправлена. Если пользователь уже отправил тебе заявку, вы стали друзьями.",
      );
      setFriendsRefresh((value) => value + 1);
    } catch (error) {
      console.error("Ошибка отправки заявки:", error);
      setNotice(
        error instanceof Error ? error.message : "Не удалось отправить заявку.",
      );
    } finally {
      setFriendActionLoading(null);
    }
  }

  async function respondToFriendRequest(
    request: FriendRequest,
    accept: boolean,
  ) {
    if (!session?.user?.id) return;
    setFriendActionLoading(request.id);
    setNotice("");

    try {
      const { error } = await supabase.rpc(
        accept ? "accept_friend_request" : "reject_friend_request",
        { request_id: request.id },
      );
      if (error) throw error;
      setNotice(
        accept
          ? "Заявка принята. Пользователь добавлен в друзья."
          : "Заявка отклонена.",
      );
      setFriendsRefresh((value) => value + 1);
    } catch (error) {
      console.error("Ошибка обработки заявки:", error);
      setNotice(
        error instanceof Error
          ? error.message
          : "Не удалось обработать заявку.",
      );
    } finally {
      setFriendActionLoading(null);
    }
  }

  function startNewChat() {
    setShowNewChat(true);
    setNotice(
      "Создание нового диалога появится после подключения поиска пользователей.",
    );
  }

  if (!session) {
    return (
      <main className="app-shell auth-shell">
        <div className="ambient ambient-one" />
        <div className="ambient ambient-two" />
        <section className="auth-card glass-panel">
          <div className="brand-lockup auth-brand">
            <div className="brand-mark">
              <Zap size={25} strokeWidth={2.5} />
            </div>
            <div>
              <div className="brand-name">
                NEX <span>WORLD</span>
              </div>
              <div className="brand-caption">YOUR WORLD. YOUR CONNECTION.</div>
            </div>
          </div>
          <div className="auth-heading">
            <span className="eyebrow">NEX CONNECTION</span>
            <h1>
              {authMode === "login" ? "С возвращением" : "Создать аккаунт"}
            </h1>
            <p>
              {authMode === "login"
                ? "Войдите в своё пространство NEX WORLD."
                : "Присоединяйтесь к новому миру общения."}
            </p>
          </div>
          <form
            className="auth-form"
            onSubmit={(event) => {
              event.preventDefault();
              void handleAuth();
            }}
          >
            <label htmlFor="auth-email">Электронная почта</label>
            <input
              id="auth-email"
              type="email"
              value={authEmail}
              onChange={(event) => setAuthEmail(event.target.value)}
              placeholder="name@example.com"
              required
            />
            <label htmlFor="auth-password">Пароль</label>
            <input
              id="auth-password"
              type="password"
              value={authPassword}
              onChange={(event) => setAuthPassword(event.target.value)}
              placeholder="Не менее 6 символов"
              minLength={6}
              required
            />
            {authError && (
              <p className="auth-message" role="status">
                {authError}
              </p>
            )}
            <button
              className="auth-submit"
              type="submit"
              disabled={authLoading}
            >
              {authLoading
                ? "Подождите..."
                : authMode === "login"
                  ? "ВОЙТИ В NEX WORLD"
                  : "СОЗДАТЬ АККАУНТ"}
            </button>
          </form>
          <div className="auth-switch">
            {authMode === "login" ? "Ещё нет аккаунта?" : "Уже есть аккаунт?"}
            <button
              type="button"
              onClick={() => {
                setAuthError("");
                setAuthMode(authMode === "login" ? "signup" : "login");
              }}
            >
              {authMode === "login" ? "Регистрация" : "Войти"}
            </button>
          </div>
          <div className="auth-footer">ВАШ МИР. ВАША СВЯЗЬ.</div>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <header className="topbar glass-panel">
        <div className="brand-lockup">
          <div className="brand-mark">
            <Zap size={21} strokeWidth={2.5} />
          </div>
          <div>
            <div className="brand-name">
              NEX <span>WORLD</span>
            </div>
            <div className="brand-caption">YOUR WORLD. YOUR CONNECTION.</div>
          </div>
        </div>
        <div className="topbar-center">
          <span className="secure-dot" /> ЗАЩИЩЁННОЕ ПРОСТРАНСТВО
        </div>
        <div className="topbar-actions">
          <button
            className="icon-button"
            aria-label="Помощь"
            onClick={() =>
              setNotice("Центр помощи будет подключён на следующем этапе.")
            }
          >
            <CircleHelp size={18} />
          </button>
          <button
            className={`icon-button ${pushEnabled ? "push-enabled" : ""}`}
            aria-label={
              pushEnabled ? "Уведомления включены" : "Включить уведомления"
            }
            title={
              pushEnabled
                ? "Push-уведомления включены"
                : "Включить Push-уведомления"
            }
            onClick={enablePushNotifications}
          >
            <Bell size={18} />
          </button>
          <button
            type="button"
            className="top-avatar"
            onClick={() => {
              setProfileDraft(profile);
              setProfileEditing(false);
              setProfileOpen(true);
            }}
            aria-label="Открыть мой профиль"
          >
            {profile.avatar ? (
              <img src={profile.avatar} alt="Аватар профиля" />
            ) : (
              "LL"
            )}
            <span className="presence" />
          </button>
        </div>
      </header>

      <section
        className={`workspace ${detailsOpen ? "" : "details-hidden"} ${mobileChat ? "mobile-chat" : ""}`}
      >
        <aside className="sidebar glass-panel">
          <div className="sidebar-heading">
            <div>
              <div className="eyebrow">ПРОСТРАНСТВО</div>
              <h1>Сообщения</h1>
            </div>
            <button
              className="new-chat-button"
              onClick={startNewChat}
              aria-label="Новый чат"
            >
              <Plus size={19} />
            </button>
          </div>
          <label className="search-box">
            <Search size={17} />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setUserSearch(event.target.value);
              }}
              placeholder="Поиск чатов и пользователей"
            />
            <kbd>⌘ K</kbd>
          </label>
          <div className="filter-tabs">
            <button
              className={filter === "all" ? "selected" : ""}
              onClick={() => setFilter("all")}
            >
              Все <span>{chats.length}</span>
            </button>
            <button
              className={filter === "personal" ? "selected" : ""}
              onClick={() => setFilter("personal")}
            >
              Личные
            </button>
            <button
              className={filter === "groups" ? "selected" : ""}
              onClick={() => setFilter("groups")}
            >
              Группы
            </button>
            <button
              className={filter === "friends" ? "selected" : ""}
              onClick={() => setFilter("friends")}
            >
              Друзья <span>{friends.length}</span>
              {incomingRequests.length > 0 && (
                <span>+{incomingRequests.length}</span>
              )}
            </button>
          </div>
          <div className="chat-list">
            {filter === "friends" ? (
              <>
                <div className="list-label">
                  ВХОДЯЩИЕ ЗАЯВКИ · {incomingRequests.length}
                </div>
                {incomingRequests.map((request) => (
                  <div className="user-search-result" key={request.id}>
                    <div className="chat-avatar lime">
                      {request.user.avatar_url ? (
                        <img src={request.user.avatar_url} alt="" />
                      ) : (
                        (
                          request.user.display_name ||
                          request.user.username ||
                          "?"
                        )
                          .slice(0, 2)
                          .toUpperCase()
                      )}
                    </div>
                    <div className="chat-copy">
                      <strong>
                        {request.user.display_name || request.user.username}
                      </strong>
                      <span>@{request.user.username || "без_ника"}</span>
                    </div>
                    <button
                      type="button"
                      disabled={friendActionLoading === request.id}
                      onClick={() => void respondToFriendRequest(request, true)}
                    >
                      Принять
                    </button>
                    <button
                      type="button"
                      className="friend-secondary-button"
                      disabled={friendActionLoading === request.id}
                      onClick={() =>
                        void respondToFriendRequest(request, false)
                      }
                    >
                      Отклонить
                    </button>
                  </div>
                ))}

                <div className="list-label">
                  ИСХОДЯЩИЕ ЗАЯВКИ · {outgoingRequests.length}
                </div>
                {outgoingRequests.map((request) => (
                  <div className="user-search-result" key={request.id}>
                    <div className="chat-avatar lime">
                      {request.user.avatar_url ? (
                        <img src={request.user.avatar_url} alt="" />
                      ) : (
                        (
                          request.user.display_name ||
                          request.user.username ||
                          "?"
                        )
                          .slice(0, 2)
                          .toUpperCase()
                      )}
                    </div>
                    <div className="chat-copy">
                      <strong>
                        {request.user.display_name || request.user.username}
                      </strong>
                      <span>
                        @{request.user.username || "без_ника"} · Ожидает ответа
                      </span>
                    </div>
                  </div>
                ))}

                <div className="list-label">МОИ ДРУЗЬЯ · {friends.length}</div>
                {friends.map((friend) => (
                  <div className="user-search-result" key={friend.id}>
                    <div className="chat-avatar lime">
                      {friend.avatar_url ? (
                        <img src={friend.avatar_url} alt="" />
                      ) : (
                        (friend.display_name || friend.username || "?")
                          .slice(0, 2)
                          .toUpperCase()
                      )}
                    </div>
                    <div className="chat-copy">
                      <strong>{friend.display_name || friend.username}</strong>
                      <span>@{friend.username || "без_ника"}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openOrCreateDirectChat(friend)}
                    >
                      Написать
                    </button>
                  </div>
                ))}

                {friendsLoading && (
                  <div className="empty-search">Загружаем друзей...</div>
                )}
                {!friendsLoading &&
                  !friends.length &&
                  !incomingRequests.length &&
                  !outgoingRequests.length && (
                    <div className="empty-search">
                      Пока здесь никого нет. Найди пользователя через поиск и
                      добавь в друзья.
                    </div>
                  )}
              </>
            ) : (
              <>
                <div className="list-label">НЕДАВНИЕ ДИАЛОГИ</div>
                {visibleChats.map((chat) => (
                  <button
                    key={chat.id}
                    className={`chat-item ${activeId === chat.id ? "active" : ""}`}
                    onClick={() => {
                      setActiveId(chat.id);
                      setMobileChat(true);
                    }}
                  >
                    <div className={`chat-avatar ${chat.color}`}>
                      {chat.avatarUrl ? (
                        <img src={chat.avatarUrl} alt="" />
                      ) : (
                        chat.initials
                      )}
                      {chat.online && <i />}
                    </div>
                    <div className="chat-copy">
                      <div className="chat-title-row">
                        <strong>{chat.name}</strong>
                        <time>{chat.time}</time>
                      </div>
                      <div className="chat-preview">
                        <span>{chat.message}</span>
                        {chat.unread > 0 && <b>{chat.unread}</b>}
                      </div>
                    </div>
                  </button>
                ))}
                {query.trim() && foundUsers.length > 0 && (
                  <>
                    <div className="list-label">ПОЛЬЗОВАТЕЛИ</div>
                    {foundUsers.map((user) => (
                      <div className="user-search-result" key={user.id}>
                        <div className="chat-avatar lime">
                          {user.avatar_url ? (
                            <img src={user.avatar_url} alt="" />
                          ) : (
                            (user.display_name || user.username || "?")
                              .slice(0, 2)
                              .toUpperCase()
                          )}
                        </div>
                        <div className="chat-copy">
                          <strong>{user.display_name}</strong>
                          <span>@{user.username || "без_ника"}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void openOrCreateDirectChat(user)}
                        >
                          Написать
                        </button>
                        <button
                          type="button"
                          className="friend-action-button"
                          disabled={
                            friends.some((friend) => friend.id === user.id) ||
                            outgoingRequests.some(
                              (request) => request.user.id === user.id,
                            ) ||
                            friendActionLoading === user.id
                          }
                          onClick={() => {
                            const incoming = incomingRequests.find(
                              (request) => request.user.id === user.id,
                            );
                            if (incoming) {
                              void respondToFriendRequest(incoming, true);
                            } else if (
                              !friends.some((friend) => friend.id === user.id)
                            ) {
                              void sendFriendRequest(user);
                            }
                          }}
                        >
                          {friends.some((friend) => friend.id === user.id)
                            ? "В друзьях"
                            : incomingRequests.some(
                                  (request) => request.user.id === user.id,
                                )
                              ? "Принять"
                              : outgoingRequests.some(
                                    (request) => request.user.id === user.id,
                                  )
                                ? "Отправлено"
                                : "Добавить"}
                        </button>
                      </div>
                    ))}
                  </>
                )}
                {query.trim() &&
                  visibleChats.length === 0 &&
                  foundUsers.length === 0 &&
                  !userSearchLoading && (
                    <div className="empty-search">
                      Чаты и пользователи не найдены
                    </div>
                  )}
              </>
            )}
          </div>
          <div className="sidebar-bottom">
            <div className="sidebar-foot">
              <span>
                {" "}
                NEX WORLD <b>0.1.0</b>
              </span>
              <span className="online-label">
                <i /> СИСТЕМА АКТИВНА
              </span>
            </div>
          </div>
        </aside>

        <section className="conversation glass-panel">
          <div className="conversation-header">
            <button
              className="icon-button mobile-back"
              onClick={() => setMobileChat(false)}
              aria-label="Назад к чатам"
            >
              <ArrowLeft size={18} />
            </button>
            <button
              type="button"
              className={`chat-avatar header-avatar avatar-profile-button ${activeChat.color}`}
              onClick={() =>
                activeChat.peerUserId &&
                void openUserProfile(activeChat.peerUserId)
              }
              aria-label="Открыть профиль собеседника"
            >
              {activeChat.avatarUrl ? (
                <img src={activeChat.avatarUrl} alt="" />
              ) : (
                activeChat.initials
              )}
              {activeChat.online && <i />}
            </button>
            <div className="conversation-person">
              <strong>{activeChat.name}</strong>
              <span>{activeChat.online ? "В сети" : activeChat.handle}</span>
            </div>
            <div className="conversation-actions">
              <button
                className="icon-button"
                onClick={() =>
                  setNotice("Аудиозвонки будут реализованы на этапе WebRTC.")
                }
                aria-label="Позвонить"
              >
                <Phone size={18} />
              </button>
              <button
                className="icon-button"
                onClick={() =>
                  setNotice("Видеозвонки будут реализованы на этапе WebRTC.")
                }
                aria-label="Видеозвонок"
              >
                <Video size={19} />
              </button>
              <span className="action-divider" />
              <button
                className={`icon-button ${detailsOpen ? "active-icon" : ""}`}
                onClick={() => setDetailsOpen(!detailsOpen)}
                aria-label="Информация о чате"
              >
                <Info size={19} />
              </button>
              <button
                className="icon-button"
                onClick={() =>
                  setNotice(
                    "Дополнительные действия появятся в следующей версии.",
                  )
                }
                aria-label="Ещё"
              >
                <MoreHorizontal size={20} />
              </button>
            </div>
          </div>
          <div className="message-area">
            <div className="date-divider">
              <span>СЕГОДНЯ</span>
            </div>
            <div className="encryption-note">
              <LockKeyhole size={13} /> Сообщения защищены. Шифрование будет
              подключено до публичного запуска.
            </div>
            {messages.map((item) => (
              <div
                key={item.id}
                className={`message-row ${item.from === "me" ? "mine" : ""}`}
              >
                {item.from === "me" ? (
                  <>
                    <div className="message-bubble">
                      {item.text}
                      <div className="message-meta">
                        <time>{item.time}</time>
                        <CheckCheck size={14} />
                      </div>
                    </div>
                    <button
                      type="button"
                      className="message-sender-avatar"
                      onClick={() => setProfileOpen(true)}
                      aria-label="Открыть мой профиль"
                    >
                      {profile.avatar ? (
                        <img src={profile.avatar} alt="" />
                      ) : (
                        "LL"
                      )}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="message-sender-avatar"
                      onClick={() =>
                        activeChat.peerUserId &&
                        void openUserProfile(activeChat.peerUserId)
                      }
                      aria-label="Открыть профиль собеседника"
                    >
                      {activeChat.avatarUrl ? (
                        <img src={activeChat.avatarUrl} alt="" />
                      ) : (
                        activeChat.initials
                      )}
                    </button>
                    <div className="message-bubble">
                      {item.text}
                      <div className="message-meta">
                        <time>{item.time}</time>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="composer-wrap">
            {showEmojiPicker && (
              <div className="emoji-panel">
                <div className="emoji-panel-head">
                  <strong>NEX EMOJI</strong>
                  <button
                    type="button"
                    className={emojiTab === "standard" ? "selected" : ""}
                    onClick={() => setEmojiTab("standard")}
                  >
                    Обычные
                  </button>
                  <button
                    type="button"
                    className={emojiTab === "nex" ? "selected" : ""}
                    onClick={() => setEmojiTab("nex")}
                  >
                    NEX ✦
                  </button>
                </div>
                <div className="emoji-grid">
                  {(emojiTab === "nex"
                    ? [
                        "👾",
                        "💚",
                        "⚡",
                        "🌍",
                        "🚀",
                        "💎",
                        "👑",
                        "🛸",
                        "😎",
                        "😍",
                        "😂",
                        "🥳",
                        "😭",
                        "😡",
                        "🤔",
                        "🥹",
                        "😘",
                        "🔥",
                        "✨",
                        "🤝",
                        "🫶",
                        "💫",
                        "🖤",
                        "👋",
                      ]
                    : [
                        "😀",
                        "😃",
                        "😄",
                        "😁",
                        "😆",
                        "😂",
                        "🤣",
                        "😊",
                        "😍",
                        "🥰",
                        "😘",
                        "😎",
                        "🤔",
                        "🙄",
                        "😭",
                        "😢",
                        "😡",
                        "🤬",
                        "🥳",
                        "😴",
                        "🤗",
                        "👍",
                        "👎",
                        "❤️",
                        "💚",
                        "🔥",
                        "✨",
                        "🙏",
                        "👏",
                        "🤝",
                        "🎉",
                        "🌍",
                      ]
                  ).map((emoji, index) => (
                    <button
                      type="button"
                      key={emoji + index}
                      onClick={() => setMessage((current) => current + emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="composer">
              <button
                className="composer-icon"
                onClick={() =>
                  setNotice(
                    "Прикрепление файлов подключим вместе с файловым хранилищем.",
                  )
                }
                aria-label="Прикрепить файл"
              >
                <Paperclip size={19} />
              </button>
              <input
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Напишите сообщение..."
              />
              <button
                className="composer-icon"
                onClick={() => setShowEmojiPicker((value) => !value)}
                aria-label="Эмодзи"
              >
                <Smile size={19} />
              </button>
              <button
                className="send-button"
                onClick={sendMessage}
                aria-label="Отправить"
              >
                <Send size={17} />
              </button>
            </div>
            <div className="composer-hint">
              <span>Enter — отправить</span>
              <span>
                Ваше пространство общения <ShieldCheck size={12} />
              </span>
            </div>
          </div>
        </section>

        {detailsOpen && (
          <aside className="details glass-panel">
            <div className="details-head">
              <span>ИНФОРМАЦИЯ</span>
              <button
                className="icon-button small mobile-close"
                onClick={() => setDetailsOpen(false)}
              >
                <X size={17} />
              </button>
            </div>
            <div className="contact-card">
              <div className={`contact-avatar ${activeChat.color}`}>
                {activeChat.initials}
                {activeChat.online && <i />}
              </div>
              <h2>{activeChat.name}</h2>
              <p>{activeChat.handle}</p>
              <div className="status-pill">
                <i /> {activeChat.online ? "В сети" : "Недавно был(а)"}
              </div>
            </div>
            <div className="detail-actions">
              <button
                onClick={() =>
                  setNotice(
                    "Уведомления для диалога будут настраиваться здесь.",
                  )
                }
              >
                <Bell size={16} />
                <span>Уведомления</span>
                <ChevronDown size={14} />
              </button>
              <button
                onClick={() =>
                  setNotice("Поиск по истории диалога будет добавлен.")
                }
              >
                <Search size={16} />
                <span>Поиск в чате</span>
                <ChevronDown size={14} />
              </button>
            </div>
            <div className="detail-section">
              <div className="detail-section-title">
                ОБЩИЕ МАТЕРИАЛЫ <span>0</span>
              </div>
              <div className="media-placeholder">
                <div>
                  <ImageIcon size={19} />
                  <span>Медиафайлы</span>
                </div>
                <div>
                  <FileText size={19} />
                  <span>Документы</span>
                </div>
              </div>
            </div>
            <div className="detail-section">
              <div className="detail-section-title">ДЕЙСТВИЯ</div>
              <button
                className="danger-action"
                onClick={() =>
                  setNotice(
                    "Управление блокировками будет доступно в настройках безопасности.",
                  )
                }
              >
                <Archive size={16} /> Заблокировать пользователя
              </button>
            </div>
            <div className="security-card">
              <ShieldCheck size={18} />
              <div>
                <strong>NEX SECURITY</strong>
                <span>Настройки приватности и защиты</span>
              </div>
            </div>
          </aside>
        )}
      </section>

      {profileOpen && (
        <div className="profile-overlay">
          <section className="profile-window glass-panel">
            <div className="profile-window-header">
              <button
                className="icon-button"
                onClick={() => {
                  setProfileEditing(false);
                  setProfileOpen(false);
                }}
              >
                ←
              </button>
              <div>
                <div className="eyebrow">NEX WORLD ACCOUNT</div>
                <h2>Мой профиль</h2>
              </div>
              {!profileEditing && (
                <button
                  className="icon-button"
                  onClick={() => {
                    setProfileDraft(profile);
                    setProfileEditing(true);
                  }}
                >
                  ✎
                </button>
              )}
            </div>
            <div className="profile-main">
              <div className="profile-large-avatar">
                {(profileEditing ? profileDraft.avatar : profile.avatar) ? (
                  <img
                    src={
                      (profileEditing ? profileDraft.avatar : profile.avatar) ||
                      ""
                    }
                    alt="Аватар профиля"
                  />
                ) : (
                  "LL"
                )}
              </div>
              <div>
                <strong>
                  {profileEditing ? profileDraft.name : profile.name}
                </strong>
                <span>
                  @{profileEditing ? profileDraft.username : profile.username}
                </span>
              </div>
            </div>
            {profileEditing ? (
              <>
                <label className="avatar-upload">
                  <span>📷 Выбрать фотографию</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={async (event) => {
                      const input = event.currentTarget;
                      const file = input.files?.[0];
                      if (!file) return;

                      if (!session?.user) {
                        setNotice("Ошибка: войдите в аккаунт.");
                        input.value = "";
                        return;
                      }

                      if (file.size > 2 * 1024 * 1024) {
                        setNotice(
                          "❌ Фото слишком большое! Размер файла: " +
                            (file.size / 1024 / 1024).toFixed(2) +
                            " МБ. Максимальный размер — 2 МБ. Выберите фото поменьше.",
                        );
                        input.value = "";
                        return;
                      }

                      let extension =
                        file.name.split(".").pop()?.toLowerCase() || "";
                      if (!["png", "jpg", "jpeg", "webp"].includes(extension)) {
                        if (file.type === "image/png") extension = "png";
                        else if (file.type === "image/webp") extension = "webp";
                        else if (file.type === "image/jpeg") extension = "jpg";
                      }

                      if (!["png", "jpg", "jpeg", "webp"].includes(extension)) {
                        setNotice(
                          "❌ Формат фотографии не поддерживается! Выберите изображение JPG, JPEG, PNG или WEBP.",
                        );
                        input.value = "";
                        return;
                      }

                      const contentType =
                        extension === "png"
                          ? "image/png"
                          : extension === "webp"
                            ? "image/webp"
                            : "image/jpeg";

                      setNotice("Проверяем аккаунт и загружаем фотографию...");

                      try {
                        const { data: authData, error: authError } =
                          await supabase.auth.getSession();

                        if (authError) throw authError;

                        const authUser = authData.session?.user;
                        if (!authUser) {
                          throw new Error(
                            "Сессия не найдена. Выйдите и войдите в аккаунт.",
                          );
                        }

                        if (authUser.id !== session.user.id) {
                          throw new Error(
                            "Аккаунт приложения и Supabase не совпадают. Перезайдите в аккаунт.",
                          );
                        }

                        const filePath =
                          authUser.id + "/" + Date.now() + "." + extension;

                        const { error } = await supabase.storage
                          .from("avatars")
                          .upload(filePath, file, {
                            contentType,
                            upsert: false,
                          });

                        if (error) {
                          throw new Error("Supabase Storage: " + error.message);
                        }

                        const { data } = supabase.storage
                          .from("avatars")
                          .getPublicUrl(filePath);

                        setProfileDraft((prev) => ({
                          ...prev,
                          avatar: data.publicUrl,
                        }));

                        setNotice(
                          "Фото загружено! Теперь нажмите «Сохранить».",
                        );
                      } catch (error) {
                        console.error("Ошибка загрузки аватара:", error);
                        const message =
                          error instanceof Error
                            ? error.message
                            : String(error);
                        setNotice("Ошибка загрузки аватара: " + message);
                      } finally {
                        input.value = "";
                      }
                    }}
                  />
                </label>
                <div className="profile-fields">
                  <label>
                    Имя и фамилия
                    <input
                      value={profileDraft.name}
                      onChange={(e) =>
                        setProfileDraft({
                          ...profileDraft,
                          name: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Имя пользователя
                    <input
                      value={profileDraft.username}
                      onChange={(e) =>
                        setProfileDraft({
                          ...profileDraft,
                          username: e.target.value
                            .replace(/^@/, "")
                            .replace(/\s/g, ""),
                        })
                      }
                    />
                  </label>
                  <label>
                    О себе
                    <textarea
                      rows={3}
                      value={profileDraft.about}
                      onChange={(e) =>
                        setProfileDraft({
                          ...profileDraft,
                          about: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Номер телефона
                    <input
                      type="tel"
                      value={profileDraft.phone}
                      onChange={(e) =>
                        setProfileDraft({
                          ...profileDraft,
                          phone: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    Электронная почта
                    <input
                      type="email"
                      value={profileDraft.email}
                      onChange={(e) =>
                        setProfileDraft({
                          ...profileDraft,
                          email: e.target.value,
                        })
                      }
                    />
                  </label>
                </div>
                <div className="profile-window-actions">
                  <button
                    className="profile-save-button"
                    onClick={() => void saveProfile()}
                  >
                    Сохранить
                  </button>
                  <button
                    className="profile-cancel-button"
                    onClick={() => {
                      setProfileDraft(profile);
                      setProfileEditing(false);
                    }}
                  >
                    Отмена
                  </button>
                </div>
              </>
            ) : (
              <div className="profile-fields">
                <label>
                  О себе<strong>{profile.about || "Не указано"}</strong>
                </label>
                <label>
                  Номер телефона<strong>{profile.phone || "Не указан"}</strong>
                </label>
                <label>
                  Электронная почта
                  <strong>{profile.email || "Не указана"}</strong>
                </label>
              </div>
            )}
            <div className="profile-save-note">
              Данные профиля синхронизируются с облаком NEX WORLD
            </div>
            <button
              className="profile-logout-button"
              onClick={() => void handleLogout()}
            >
              Выйти из аккаунта
            </button>
          </section>
        </div>
      )}

      {viewProfileLoading && (
        <div className="modal-backdrop">
          <div className="new-chat-modal glass-panel">Загружаем профиль...</div>
        </div>
      )}
      {viewedProfile && (
        <div className="modal-backdrop" onClick={() => setViewedProfile(null)}>
          <section
            className="profile-window glass-panel"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="profile-window-header">
              <div>
                <div className="eyebrow">NEX WORLD USER</div>
                <h2>Профиль пользователя</h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setViewedProfile(null)}
                aria-label="Закрыть"
              >
                <X size={18} />
              </button>
            </div>
            <div className="profile-main">
              <div className="profile-large-avatar">
                {viewedProfile.avatar_url ? (
                  <img
                    src={viewedProfile.avatar_url}
                    alt="Аватар пользователя"
                  />
                ) : (
                  (viewedProfile.display_name || viewedProfile.username || "?")
                    .slice(0, 2)
                    .toUpperCase()
                )}
              </div>
              <div>
                <strong>{viewedProfile.display_name || "Пользователь"}</strong>
                <span>@{viewedProfile.username || "без_ника"}</span>
              </div>
            </div>
            <div className="profile-fields">
              <label>
                О себе<strong>{viewedProfile.about || "Не указано"}</strong>
              </label>
            </div>
            <button
              className="profile-save-button"
              onClick={() => {
                const user = viewedProfile;
                setViewedProfile(null);
                void openOrCreateDirectChat(user);
              }}
            >
              Написать сообщение
            </button>
          </section>
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          <Info size={16} />
          {notice}
          <button onClick={() => setNotice("")} aria-label="Закрыть">
            <X size={15} />
          </button>
        </div>
      )}
      {showNewChat && (
        <div className="modal-backdrop" onClick={() => setShowNewChat(false)}>
          <div
            className="new-chat-modal glass-panel"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-title">
              <div>
                <span className="eyebrow">NEX CONNECTION</span>
                <h2>Новый диалог</h2>
              </div>
              <button
                className="icon-button"
                onClick={() => setShowNewChat(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void searchUsers();
              }}
            >
              <label className="search-box">
                <Search size={17} />
                <input
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder="Имя или никнейм пользователя"
                />
                <button type="submit" disabled={userSearchLoading}>
                  {userSearchLoading ? "..." : "Найти"}
                </button>
              </label>
            </form>
            <div className="user-search-results">
              {foundUsers.map((user) => (
                <div className="user-search-result" key={user.id}>
                  <div className="chat-avatar lime">
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt="" />
                    ) : (
                      (user.display_name || user.username || "?")
                        .slice(0, 2)
                        .toUpperCase()
                    )}
                  </div>
                  <div className="chat-copy">
                    <strong>{user.display_name}</strong>
                    <span>@{user.username || "без_ника"}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void openOrCreateDirectChat(user)}
                  >
                    Открыть
                  </button>
                </div>
              ))}
              {!userSearchLoading &&
                userSearch.trim() &&
                foundUsers.length === 0 && (
                  <div className="empty-search">Пользователи не найдены</div>
                )}
              {!userSearch.trim() && (
                <div className="coming-soon">
                  <Users size={17} /> Найди собеседника по имени или никнейму
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <footer className="page-footer">
        <span>© 2026 NEX WORLD</span>
        <span>
          BUILT FOR CONNECTION <span className="footer-spark">✳</span>
        </span>
      </footer>
    </main>
  );
}
