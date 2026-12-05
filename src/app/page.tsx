'use client';
import { useState, useEffect, useRef } from 'react';

type Comment = { id: string; displayName: string; content: string; gifUrl: string | null; likes: number; createdAt: string };
type Post = { id: string; displayName: string; content: string; gifUrl: string | null; authorKey: string | null; likes: number; createdAt: string; comments: Comment[] };
type DirectMessage = { id: string; senderKey: string; senderName: string; receiverKey: string; content: string; createdAt: string };
type ProfileData = { name: string; posts: Post[]; replies: Comment[]; authorKey: string };

const Logo = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 1024 1024">
    <rect width="1024" height="1024" fill="#000000"/><g fill="#FFFFFF"><circle cx="512" cy="350" r="105"/>
    <path d="M300 760 V690 A212 212 0 0 1 724 690 V760 H620 V690 A108 108 0 0 0 404 690 V760 Z"/><circle cx="300" cy="390" r="80"/>
    <path d="M145 720 V680 A155 155 0 0 1 375 560 L415 590 A110 110 0 0 0 250 680 V720 Z"/><circle cx="724" cy="390" r="80"/>
    <path d="M609 590 L649 560 A155 155 0 0 1 879 680 V720 H774 V680 A110 110 0 0 0 609 590 Z"/><circle cx="145" cy="450" r="60"/>
    <path d="M28 680 V650 A117 117 0 0 1 175 545 L195 565 A85 85 0 0 0 118 650 V680 Z"/><circle cx="879" cy="450" r="60"/>
    <path d="M829 565 L849 545 A117 117 0 0 1 996 650 V680 H906 V650 A85 85 0 0 0 829 565 Z"/></g>
  </svg>
);

const getOrbGradient = (name: string) => {
  const gradients = [
    'radial-gradient(circle, rgba(139,92,246,0.8) 0%, rgba(139,92,246,0) 70%)',
    'radial-gradient(circle, rgba(219,39,119,0.8) 0%, rgba(219,39,119,0) 70%)',
    'radial-gradient(circle, rgba(56,189,248,0.8) 0%, rgba(56,189,248,0) 70%)',
    'radial-gradient(circle, rgba(52,211,153,0.8) 0%, rgba(52,211,153,0) 70%)',
    'radial-gradient(circle, rgba(251,146,60,0.8) 0%, rgba(251,146,60,0) 70%)'
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return gradients[Math.abs(hash) % gradients.length];
};

export default function Home() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [content, setContent] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [sort, setSort] = useState<'new' | 'hot'>('new');
  const [tab, setTabState] = useState<'feed' | 'search' | 'my-posts' | 'inbox'>('feed');
  const [searchQuery, setSearchQuery] = useState('');
  const [openThreads, setOpenThreads] = useState<Set<string>>(new Set());
  const [replyTexts, setReplyTexts] = useState<{ [key: string]: string }>({});
  const [canPost, setCanPost] = useState(true);
  const [cooldown, setCooldown] = useState(0);
  const [isComposerOpen, setIsComposerOpen] = useState(false);

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [deviceKey, setDeviceKey] = useState<string | null>(null);
  const [inboxMessages, setInboxMessages] = useState<DirectMessage[]>([]);
  const [dmTexts, setDmTexts] = useState<{ [key: string]: string }>({});
  
  const [viewingProfile, setViewingProfile] = useState<ProfileData | null>(null);
  const [profileTab, setProfileTab] = useState<'echoes' | 'whispers'>('echoes');
  const [trendingTags, setTrendingTags] = useState<{tag: string, count: number}[]>([]);

  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [likedComments, setLikedComments] = useState<Set<string>>(new Set());
  const [replyingTo, setReplyingTo] = useState<{ id: string, name: string } | null>(null);

  const [whisperNames, setWhisperNames] = useState<{ [key: string]: string }>({});
  const [dmTarget, setDmTarget] = useState<ProfileData | null>(null);
  const [dmName, setDmName] = useState('');
  const [amplifyTarget, setAmplifyTarget] = useState<Post | null>(null);
  const [amplifyText, setAmplifyText] = useState('');
  const [amplifyName, setAmplifyName] = useState('');

  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let key = localStorage.getItem('masses_device_key');
    if (!key) {
      key = 'rk_' + crypto.randomUUID();
      localStorage.setItem('masses_device_key', key);
    }
    setDeviceKey(key);
    
    const savedLikes = JSON.parse(localStorage.getItem('masses_likes') || '{"posts":[],"comments":[]}');
    setLikedPosts(new Set(savedLikes.posts));
    setLikedComments(new Set(savedLikes.comments));

    const savedTab = localStorage.getItem('masses_current_tab');
    if (savedTab) setTabState(savedTab as any);

    const fetchTrends = async () => {
      const res = await fetch('/api/posts', { method: 'PATCH' });
      const data = await res.json();
      if (data.trending) setTrendingTags(data.trending);
    };
    fetchTrends();
  }, []);

  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
      return () => clearTimeout(timer);
    } else {
      setCanPost(true);
    }
  }, [cooldown]);

  useEffect(() => {
    if (tab === 'inbox' && activeChat) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [inboxMessages, tab, activeChat]);

  const setTab = (newTab: 'feed' | 'search' | 'my-posts' | 'inbox') => {
    setTabState(newTab);
    setViewingProfile(null);
    setActiveChat(null);
    localStorage.setItem('masses_current_tab', newTab);
  };

  useEffect(() => { 
    if (deviceKey && !viewingProfile) {
      if (tab === 'inbox') fetchInbox();
      else fetchPosts(); 
    }
  }, [sort, tab, deviceKey, viewingProfile]);

  useEffect(() => {
    if (tab === 'search') {
      const delayDebounceFn = setTimeout(() => {
        fetchPosts();
      }, 400);
      return () => clearTimeout(delayDebounceFn);
    }
  }, [searchQuery]);

  const fetchPosts = async () => {
    if (tab !== 'search') setIsLoading(true);
    
    let url = '/api/posts';
    if (tab === 'my-posts') url = `/api/posts?authorKey=${deviceKey}`;
    else if (tab === 'search' && searchQuery) url = `/api/posts?q=${encodeURIComponent(searchQuery)}`;
    else url = `/api/posts?sort=${sort}`;
    
    const res = await fetch(url);
    const data = await res.json();
    setPosts(data.posts || []);
    setIsLoading(false);
  };

  const fetchInbox = async () => {
    setIsLoading(true);
    const res = await fetch(`/api/inbox?key=${deviceKey}`);
    const data = await res.json();
    setInboxMessages(data.messages || []);
    setIsLoading(false);
  };

  const handleLikePost = async (postId: string) => {
    if (likedPosts.has(postId)) return;
    const newLikes = new Set(likedPosts).add(postId);
    setLikedPosts(newLikes);
    localStorage.setItem('masses_likes', JSON.stringify({ posts: Array.from(newLikes), comments: Array.from(likedComments) }));
    setPosts(posts.map(p => p.id === postId ? { ...p, likes: (p.likes || 0) + 1 } : p));
    await fetch('/api/likes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: postId, type: 'post' }) });
  };

  const handleLikeComment = async (commentId: string) => {
    if (likedComments.has(commentId)) return;
    const newLikes = new Set(likedComments).add(commentId);
    setLikedComments(newLikes);
    localStorage.setItem('masses_likes', JSON.stringify({ posts: Array.from(likedPosts), comments: Array.from(newLikes) }));
    setPosts(posts.map(p => ({
      ...p,
      comments: p.comments.map(c => c.id === commentId ? { ...c, likes: (c.likes || 0) + 1 } : c)
    })));
    await fetch('/api/likes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: commentId, type: 'comment' }) });
  };

  const checkVerification = (authorKey: string) => {
    if (!authorKey || authorKey === 'unknown') return false;
    const userPosts = posts.filter(p => p.authorKey === authorKey);
    let totalLikes = 0;
    let totalReplies = 0; 
    userPosts.forEach(p => {
      totalLikes += (p.likes || 0);
      totalReplies += p.comments.length; 
    });
    return totalLikes >= 3 && totalReplies >= 3;
  };

  const openProfile = (name: string, authorKey: string) => {
    const userPosts = posts.filter(p => p.authorKey === authorKey);
    const userReplies: Comment[] = [];
    posts.forEach(p => {
      p.comments.forEach(c => {
        if (c.displayName === name) userReplies.push(c);
      });
    });
    const isMe = authorKey === deviceKey;
    const displayName = userPosts.length > 0 ? userPosts[0].displayName : name;
    setViewingProfile({ name: displayName, posts: userPosts, replies: userReplies, authorKey: isMe ? (deviceKey || 'me') : authorKey });
    setProfileTab('echoes');
  };

  const submitPost = async () => {
    if (!content.trim() || !canPost) return;
    setCanPost(false);
    setCooldown(60);
    const res = await fetch('/api/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, display_name: displayName, authorKey: deviceKey }) });
    if (res.ok) {
      const newPost = await res.json();
      if (newPost.id) {
        const currentIds = JSON.parse(localStorage.getItem('masses_my_posts') || '[]');
        localStorage.setItem('masses_my_posts', JSON.stringify([...currentIds, newPost.id]));
      }
      setContent(''); setDisplayName(''); setIsComposerOpen(false); 
      fetchPosts();
    } else {
      setCanPost(true); setCooldown(0);
    }
  };

  const sendDM = async () => {
    if (!dmTarget || !dmTexts[dmTarget.name]?.trim()) return;
    
    const nameToUse = dmName.trim() || 'Anonymous';
    
    await fetch('/api/inbox', { 
      method: 'POST', 
      headers: { 'Content-Type': 'application/json' }, 
      body: JSON.stringify({ 
        senderKey: deviceKey, 
        senderName: nameToUse,
        receiverKey: dmTarget.authorKey, 
        content: dmTexts[dmTarget.name] 
      }) 
    });
    
    setDmTexts({ ...dmTexts, [dmTarget.name]: '' });
    setDmName('');
    setDmTarget(null);
    alert("Whisper sent!");
  };

  const submitReply = async (postId: string) => {
    let text = replyTexts[postId];
    if (!text?.trim()) return;
    
    if (replyingTo && replyingTo.id === postId) {
      text = `@${replyingTo.name} ${text}`;
      setReplyingTo(null);
    }

    const nameToUse = whisperNames[postId]?.trim() || 'Anonymous';
    await fetch(`/api/posts/${postId}/comments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text, display_name: nameToUse }) });
    setReplyTexts({ ...replyTexts, [postId]: '' });
    setWhisperNames({ ...whisperNames, [postId]: '' });
    fetchPosts();
  };

  const handleAmplify = async () => {
    if (!amplifyTarget || !canPost) return;
    
    setCanPost(false);
    setCooldown(60);

    let newContent = `Amplifying @${amplifyTarget.displayName}:\n"${amplifyTarget.content}"`;
    if (amplifyText.trim()) {
      newContent = `"${amplifyText.trim()}"\n\n— Amplifying @${amplifyTarget.displayName}:\n"${amplifyTarget.content}"`;
    }

    const res = await fetch('/api/posts', { 
      method: 'POST', 
      headers: { 'Content-Type': 'application/json' }, 
      body: JSON.stringify({ 
        content: newContent, 
        display_name: amplifyName.trim() || displayName || 'Anonymous',
        authorKey: deviceKey 
      }) 
    });

    if (res.ok) {
      const newPost = await res.json();
      if (newPost.id) {
        const currentIds = JSON.parse(localStorage.getItem('masses_my_posts') || '[]');
        localStorage.setItem('masses_my_posts', JSON.stringify([...currentIds, newPost.id]));
      }
      setAmplifyTarget(null);
      setAmplifyText('');
      setAmplifyName('');
      setTab('feed');
      fetchPosts();
    } else {
      setCanPost(true); setCooldown(0);
    }
  };

  const toggleThread = (id: string) => {
    const newSet = new Set(openThreads);
    if (newSet.has(id)) newSet.delete(id); else newSet.add(id);
    setOpenThreads(newSet);
  };

  const restoreKey = () => {
    const input = prompt("Paste your Secret Recovery Key here:");
    if (input && (input.trim().startsWith('dk_') || input.trim().startsWith('rk_'))) {
      localStorage.setItem('masses_device_key', input.trim());
      window.location.reload(); 
    } else { alert("Invalid key format."); }
  };

  const timeAgo = (date: string) => {
    const seconds = Math.floor((new Date().getTime() - new Date(date).getTime()) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  return (
    <div className="fixed inset-0 bg-[#08080A] flex justify-center overflow-hidden">
      <div className="w-full max-w-[600px] h-full flex flex-col bg-[#08080A] text-[#E5E5E5] font-sans selection:bg-[#8B5CF6]/30 border-x border-[#1C1C1E]">
        
        <header className="flex-shrink-0 bg-[#08080A]/90 backdrop-blur-xl border-b border-[#1C1C1E] p-5 flex justify-between items-center z-40">
          <div className="flex items-center gap-3">
            {viewingProfile || (tab === 'inbox' && activeChat) ? (
              <button onClick={() => { setViewingProfile(null); setActiveChat(null); }} className="text-[#888] hover:text-white flex items-center gap-2 font-medium text-sm">← Back</button>
            ) : (
              <>
                <button onClick={() => setIsMenuOpen(true)} className="text-[#888] hover:text-white p-2 -ml-2">
                   <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" /></svg>
                </button>
                <Logo className="w-7 h-7 rounded-lg" />
                <span className="text-xl font-bold tracking-tight text-white">Masses</span>
              </>
            )}
          </div>
          {tab === 'feed' && !viewingProfile && (
            <button onClick={() => setSort(sort === 'new' ? 'hot' : 'new')} className="text-xs font-medium text-[#888] bg-[#111] px-3 py-1.5 rounded-full border border-[#222]"> {sort === 'new' ? 'Newest' : 'Hot'}</button>
          )}
        </header>

        <main className="flex-1 overflow-hidden relative flex flex-col">
          {viewingProfile ? (
            <div className="flex-1 overflow-y-auto pb-10 relative">
              {viewingProfile.authorKey !== deviceKey && viewingProfile.authorKey !== 'me' && (
                <button onClick={() => setDmTarget(viewingProfile)} className="absolute top-4 right-4 p-3 bg-[#111] border border-[#222] rounded-full z-10 hover:border-[#8B5CF6]">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 text-[#888]"><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" /></svg>
                </button>
              )}
              <div className="p-8 border-b border-[#1C1C1E] flex flex-col items-center bg-[#0A0A0C]">
                <div className="relative mb-4">
                  <div className="w-20 h-20 rounded-full" style={{ background: getOrbGradient(viewingProfile.name) }} />
                  <div className="absolute inset-0 flex items-center justify-center text-2xl font-bold text-white">{viewingProfile.name.charAt(0).toUpperCase()}</div>
                </div>
                <div className="flex items-center gap-2 mb-1">
                  <h2 className="text-2xl font-bold text-white">{viewingProfile.name}</h2>
                  {checkVerification(viewingProfile.authorKey) && (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 text-[#8B5CF6]"><path fillRule="evenodd" d="M8.603 3.799A4.49 4.49 0 0112 2.25c1.357 0 2.573.6 3.397 1.549a4.49 4.49 0 013.498 1.307 4.491 4.491 0 011.307 3.497A4.49 4.49 0 0121.75 12a4.49 4.49 0 01-1.549 3.397 4.491 4.491 0 01-1.307 3.497 4.491 4.491 0 01-3.497 1.307A4.49 4.49 0 0112 21.75a4.49 4.49 0 01-3.397-1.549 4.49 4.49 0 01-3.498-1.306 4.491 4.491 0 01-1.307-3.498A4.49 4.49 0 012.25 12c0-1.357.6-2.573 1.549-3.397a4.49 4.49 0 011.307-3.497 4.49 4.49 0 013.497-1.307zm7.007 6.387a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clipRule="evenodd" /></svg>)}
                </div>
                <p className="text-xs text-[#888] mb-4">{checkVerification(viewingProfile.authorKey) ? 'Trusted Voice' : 'Anonymous Voice'}</p>
              </div>
              <div className="flex border-b border-[#1C1C1E] sticky top-0 bg-[#08080A] z-10">
                <button onClick={() => setProfileTab('echoes')} className={`flex-1 py-4 text-sm font-medium ${profileTab === 'echoes' ? 'text-white border-b-2 border-white' : 'text-[#888]'}`}>Echoes ({viewingProfile.posts.length})</button>
                <button onClick={() => setProfileTab('whispers')} className={`flex-1 py-4 text-sm font-medium ${profileTab === 'whispers' ? 'text-white border-b-2 border-white' : 'text-[#888]'}`}>Whispers ({viewingProfile.replies.length})</button>
              </div>
              <div className="p-5 space-y-6">
                {profileTab === 'echoes' ? (
                  viewingProfile.posts.length === 0 ? <p className="text-center text-[#888] mt-10">No Echoes yet.</p> :
                  viewingProfile.posts.map(p => (<div key={p.id} className="p-5 bg-[#111] border border-[#222] rounded-2xl"><p className="text-[16px] font-serif mb-3 leading-relaxed text-[#E5E5E5]">{p.content}</p><span className="text-xs text-[#666]">{timeAgo(p.createdAt)}</span></div>))
                ) : (
                  viewingProfile.replies.length === 0 ? <p className="text-center text-[#888] mt-10">No Whispers yet.</p> :
                  viewingProfile.replies.map((r, i) => (<div key={i} className="p-5 bg-[#111] border border-[#222] rounded-2xl"><p className="text-[16px] font-serif mb-3 leading-relaxed text-[#E5E5E5]">"{r.content}"</p><span className="text-xs text-[#666]">{timeAgo(r.createdAt)}</span></div>))
                )}
              </div>
            </div>
          ) : isLoading ? (
            <div className="p-5 space-y-6 overflow-y-auto">{[1,2,3].map(i => <div key={i} className="animate-pulse p-5 bg-[#111] rounded-2xl"><div className="h-3 w-24 bg-[#222] rounded mb-4"></div><div className="h-4 w-full bg-[#222] rounded mb-2"></div><div className="h-4 w-2/3 bg-[#222] rounded"></div></div>)}</div> 
          ) : tab === 'search' ? (
            <div className="p-5 space-y-6 overflow-y-auto h-full">
              <input type="text" placeholder="Search the collective mind..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full bg-[#111] border border-[#222] rounded-xl p-4 text-white text-sm outline-none focus:border-[#8B5CF6] placeholder-[#666]" />
              
              {posts.length > 0 && <h3 className="text-xs font-semibold text-[#888] uppercase tracking-wider mt-6 mb-3">Search Results</h3>}
              
              {posts.length === 0 && searchQuery ? (
                 <div className="text-center text-[#888] text-sm mt-10">Searching the void...</div>
              ) : (
                <div className="space-y-6">
                  {trendingTags.map(t => (<button key={t.tag} onClick={() => setSearchQuery(t.tag)} className="px-4 py-2 bg-[#111] border border-[#222] rounded-full text-sm text-[#E5E5E5] hover:border-[#8B5CF6] mr-2 mb-2">{t.tag} <span className="text-[10px] text-[#666] ml-1">{t.count}</span></button>))}
                </div>
              )}
            </div>
          ) : tab === 'inbox' ? (
            <div className="flex flex-col h-full relative">
              {!activeChat ? (
                <div className="p-4 space-y-2 overflow-y-auto h-full">
                  <h2 className="text-sm font-semibold text-white mb-4 px-2">Your Whispers</h2>
                  {Object.values(inboxMessages.filter(m => m.senderKey === deviceKey || m.receiverKey === deviceKey).reduce((acc: any, msg) => {
                    const partner = msg.senderKey === deviceKey ? msg.receiverKey : msg.senderKey;
                    if (!acc[partner]) acc[partner] = { partner, lastMsg: msg };
                    return acc;
                  }, {})).length === 0 ? (
                    <div className="text-center text-[#888] mt-10">You haven't whispered to anyone yet.</div>
                  ) : (
                    Object.values(inboxMessages.filter(m => m.senderKey === deviceKey || m.receiverKey === deviceKey).reduce((acc: any, msg) => {
                      const partner = msg.senderKey === deviceKey ? msg.receiverKey : msg.senderKey;
                      if (!acc[partner]) acc[partner] = { partner, lastMsg: msg };
                      return acc;
                    }, {})).map((chat: any) => (
                      <div key={chat.partner} onClick={() => setActiveChat(chat.partner)} className="p-4 bg-[#111] border border-[#222] rounded-2xl cursor-pointer hover:border-[#8B5CF6] transition-all flex items-center gap-3">
                        <div className="relative w-10 h-10 flex-shrink-0 flex items-center justify-center rounded-full" style={{ background: getOrbGradient(chat.partner) }}>
                           <span className="text-sm font-bold text-white">{chat.partner.charAt(0).toUpperCase()}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-white">Anon_{chat.partner.slice(0,4)}</p>
                          <p className="text-xs text-[#888] truncate">{chat.lastMsg.content}</p>
                        </div>
                        <span className="text-[10px] text-[#666]">{timeAgo(chat.lastMsg.createdAt)}</span>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <div className="flex flex-col h-full">
                  <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-20">
                    {inboxMessages.filter(m => (m.senderKey === activeChat && m.receiverKey === deviceKey) || (m.receiverKey === activeChat && m.senderKey === deviceKey)).slice().reverse().map(msg => {
                      const isMe = msg.senderKey === deviceKey;
                      return (
                        <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                          <span className="text-[10px] text-[#666] mb-1 px-1">{isMe ? 'You' : (msg.senderName || 'Anonymous')}</span>
                          <div className={`max-w-[80%] p-3 rounded-2xl text-[15px] font-serif leading-relaxed ${isMe ? 'bg-[#8B5CF6] text-white rounded-br-sm' : 'bg-[#111] border border-[#222] text-[#E5E5E5] rounded-bl-sm'}`}>
                            <p>{msg.content}</p>
                          </div>
                          <span className="text-[10px] text-[#666] mt-1 px-1">{timeAgo(msg.createdAt)}</span>
                        </div>
                      )
                    })}
                    <div ref={chatEndRef} />
                  </div>

                  <div className="flex-shrink-0 p-3 bg-[#08080A] border-t border-[#1C1C1E]">
                    <div className="flex gap-2">
                      <input type="text" placeholder="Reply in private..." onChange={(e) => setDmTexts({...dmTexts, 'reply': e.target.value})} className="flex-1 bg-[#111] border border-[#222] rounded-full px-4 py-2.5 text-sm text-white outline-none focus:border-[#8B5CF6]" />
                      <button onClick={async () => {
                         if (dmTexts['reply']?.trim()) {
                           await fetch('/api/inbox', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ senderKey: deviceKey, senderName: dmName || 'Anonymous', receiverKey: activeChat, content: dmTexts['reply'] })});
                           setDmTexts({...dmTexts, 'reply': ''});
                           fetchInbox();
                         }
                      }} className="text-sm font-semibold bg-[#8B5CF6] text-white px-4 rounded-full">Send</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : posts.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-20 text-center mt-10 overflow-y-auto"><Logo className="w-16 h-16 mb-6 opacity-20" /><p className="text-[#888] text-sm">The silence is deafening. Be the first voice.</p></div>
          ) : (
            <div className="flex-1 overflow-y-auto pb-24">
              {posts.map((post) => {
                const isOpen = openThreads.has(post.id);
                return (
                  <div key={post.id} className="p-5 border-b border-[#1C1C1E] hover:bg-[#0A0A0C] transition-colors flex flex-col">
                    <div className="flex items-center gap-3 mb-3 cursor-pointer" onClick={() => openProfile(post.displayName, post.authorKey || 'unknown')}>
                      <div className="relative w-10 h-10 flex-shrink-0 flex items-center justify-center rounded-full" style={{ background: getOrbGradient(post.displayName) }}>
                         <span className="text-sm font-bold text-white">{post.displayName.charAt(0).toUpperCase()}</span>
                      </div>
                      <div className="flex flex-col">
                         <span className="text-sm font-semibold text-white flex items-center gap-1.5">
                           {post.displayName}
                           {checkVerification(post.authorKey || 'unknown') && (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 text-[#8B5CF6]"><path fillRule="evenodd" d="M8.603 3.799A4.49 4.49 0 0112 2.25c1.357 0 2.573.6 3.397 1.549a4.49 4.49 0 013.498 1.307 4.491 4.491 0 011.307 3.497A4.49 4.49 0 0121.75 12a4.49 4.49 0 01-1.549 3.397 4.491 4.491 0 01-1.307 3.497 4.491 4.491 0 01-3.497 1.307A4.49 4.49 0 0112 21.75a4.49 4.49 0 01-3.397-1.549 4.49 4.49 0 01-3.498-1.306 4.491 4.491 0 01-1.307-3.498A4.49 4.49 0 012.25 12c0-1.357.6-2.573 1.549-3.397a4.49 4.49 0 011.307-3.497 4.49 4.49 0 013.497-1.307zm7.007 6.387a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clipRule="evenodd" /></svg>)}
                         </span>
                         <span className="text-xs text-[#666]">{timeAgo(post.createdAt)}</span>
                      </div>
                    </div>
                    
                    <p className="text-[17px] mb-4 whitespace-pre-wrap leading-relaxed text-[#E5E5E5] font-serif">{post.content}</p>
                    
                    <div className="flex items-center gap-6">
                      <button onClick={() => toggleThread(post.id)} className={`flex items-center gap-2 text-sm ${isOpen ? 'text-[#8B5CF6]' : 'text-[#888] hover:text-white'}`}>
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" /></svg>{post.comments.length}
                      </button>
                      <button onClick={() => handleLikePost(post.id)} className={`flex items-center gap-2 text-sm ${likedPosts.has(post.id) ? 'text-[#DB2777]' : 'text-[#888] hover:text-white'}`}>
                        <svg xmlns="http://www.w3.org/2000/svg" fill={likedPosts.has(post.id) ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" /></svg>{post.likes}
                      </button>
                      <button onClick={() => setAmplifyTarget(post)} className="flex items-center gap-2 text-sm text-[#888] hover:text-white">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" /></svg>Amplify
                      </button>
                    </div>
                    
                    {isOpen && (
                      <div className="mt-4 space-y-4 pl-4 border-l-2 border-[#1C1C1E]">
                        {post.comments.map(c => (
                          <div key={c.id} className="flex gap-3">
                            <div className="relative w-7 h-7 flex-shrink-0 flex items-center justify-center rounded-full mt-1" style={{ background: getOrbGradient(c.displayName) }}>
                               <span className="text-[10px] font-bold text-white">{c.displayName.charAt(0).toUpperCase()}</span>
                            </div>
                            <div className="flex-1">
                              <div className="flex justify-between items-center mb-1">
                                <span className="text-xs text-[#888] font-semibold">{c.displayName}</span>
                                <div className="flex items-center gap-3">
                                  <button onClick={() => setReplyingTo({ id: post.id, name: c.displayName })} className="text-[10px] text-[#888] hover:text-[#8B5CF6]">Reply</button>
                                  <button onClick={() => handleLikeComment(c.id)} className={`flex items-center gap-1 text-[10px] ${likedComments.has(c.id) ? 'text-[#DB2777]' : 'text-[#888]'}`}>
                                    <svg xmlns="http://www.w3.org/2000/svg" fill={likedComments.has(c.id) ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3"><path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" /></svg>{c.likes}
                                  </button>
                                </div>
                              </div>
                              <span className="text-[15px] text-[#E5E5E5] font-serif leading-relaxed">{c.content}</span>
                            </div>
                          </div>
                        ))}
                        <div className="flex gap-2 mt-4 pl-10 flex-col">
                          {replyingTo && replyingTo.id === post.id && (
                            <div className="flex justify-between items-center text-xs text-[#8B5CF6] mb-1 bg-[#8B5CF6]/10 p-2 rounded-lg">Replying to @{replyingTo.name}<button onClick={() => setReplyingTo(null)} className="text-[#888]">✕</button></div>
                          )}
                          <div className="flex gap-2 mb-2">
                             <input type="text" placeholder="Display Name (Optional)" value={whisperNames[post.id] || ''} onChange={(e) => setWhisperNames({ ...whisperNames, [post.id]: e.target.value })} className="w-full bg-[#111] border border-[#222] rounded-lg p-2.5 text-xs text-[#E5E5E5] outline-none focus:border-[#8B5CF6] placeholder-[#666]" />
                          </div>
                          <div className="flex gap-2">
                            <input type="text" placeholder={replyingTo ? `Reply to @${replyingTo.name}...` : "Whisper publicly..."} value={replyTexts[post.id] || ''} onChange={(e) => setReplyTexts({ ...replyTexts, [post.id]: e.target.value })} className="flex-1 bg-[#111] border border-[#222] rounded-lg p-3 text-sm outline-none focus:border-[#8B5CF6] text-white placeholder-[#666]" onKeyDown={(e) => e.key === 'Enter' && submitReply(post.id)} />
                            <button onClick={() => submitReply(post.id)} className="text-sm font-bold px-4 text-[#8B5CF6] bg-[#8B5CF6]/10 rounded-lg">Reply</button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </main>

        <nav className="flex-shrink-0 bg-[#08080A]/95 backdrop-blur-xl border-t border-[#1C1C1E] flex justify-around items-center h-16 z-50 px-2">
          <button onClick={() => setTab('feed')} className={`flex flex-col items-center justify-center w-full h-full gap-1 ${tab === 'feed' ? 'text-[#8B5CF6]' : 'text-[#666] hover:text-[#888]'}`}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" /></svg>
            <span className="text-[10px] font-medium">Echoes</span>
          </button>
          <button onClick={() => setTab('search')} className={`flex flex-col items-center justify-center w-full h-full gap-1 ${tab === 'search' ? 'text-[#8B5CF6]' : 'text-[#666] hover:text-[#888]'}`}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" /></svg>
            <span className="text-[10px] font-medium">Explore</span>
          </button>
          <button onClick={() => setTab('my-posts')} className={`flex flex-col items-center justify-center w-full h-full gap-1 ${tab === 'my-posts' ? 'text-[#8B5CF6]' : 'text-[#666] hover:text-[#888]'}`}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" /></svg>
            <span className="text-[10px] font-medium">My Echoes</span>
          </button>
          <button onClick={() => setTab('inbox')} className={`flex flex-col items-center justify-center w-full h-full gap-1 ${tab === 'inbox' ? 'text-[#8B5CF6]' : 'text-[#666] hover:text-[#888]'}`}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" /></svg>
            <span className="text-[10px] font-medium">Whispers</span>
          </button>
        </nav>

        {tab === 'feed' && !viewingProfile && (
          <button onClick={() => setIsComposerOpen(true)} className="fixed bottom-24 right-6 w-14 h-14 bg-[#8B5CF6] rounded-full flex items-center justify-center shadow-[0_4px_20px_rgba(139,92,246,0.4)] hover:scale-105 active:scale-95 transition-transform z-40 md:right-[calc(50%-300px+24px)]">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-7 h-7 text-white"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
          </button>
        )}

        {amplifyTarget && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => setAmplifyTarget(null)}>
            <div className="w-full max-w-[400px] bg-[#111] border border-[#222] rounded-2xl p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
              <h3 className="text-white font-bold mb-4">Amplify this Echo</h3>
              <div className="p-3 bg-[#08080A] border border-[#222] rounded-xl mb-4 text-sm text-[#888] italic font-serif border-l-2 border-l-[#8B5CF6]">"{amplifyTarget.content}"</div>
              <input type="text" placeholder="Display Name (Optional)" value={amplifyName} onChange={(e) => setAmplifyName(e.target.value)} className="w-full bg-transparent border-b border-[#222] pb-2 mb-4 text-sm text-[#E5E5E5] outline-none focus:border-[#8B5CF6] placeholder-[#666]" />
              <textarea placeholder="Add your own context..." value={amplifyText} onChange={(e) => setAmplifyText(e.target.value)} className="w-full bg-[#08080A] border border-[#222] rounded-xl p-3 text-sm text-white outline-none focus:border-[#8B5CF6] mb-6 resize-none placeholder-[#666] font-serif" rows={3} />
              <div className="flex justify-end gap-3">
                <button onClick={() => setAmplifyTarget(null)} className="text-sm text-[#888]">Cancel</button>
                <button onClick={handleAmplify} className="text-sm font-bold bg-[#8B5CF6] text-white px-5 py-2.5 rounded-xl flex items-center gap-2 hover:bg-[#7C3AED]">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" /></svg>Share
                </button>
              </div>
            </div>
          </div>
        )}

        {dmTarget && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => setDmTarget(null)}>
            <div className="w-full max-w-[400px] bg-[#111] border border-[#222] rounded-2xl p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
              <h3 className="text-white font-bold mb-1">Private Whisper to {dmTarget.name}</h3>
              <p className="text-xs text-[#888] mb-6">This message is sealed and hidden from the public.</p>
              <input type="text" placeholder="Display Name (Optional)" value={dmName} onChange={(e) => setDmName(e.target.value)} className="w-full bg-transparent border-b border-[#222] pb-2 mb-4 text-sm text-[#E5E5E5] outline-none focus:border-[#8B5CF6] placeholder-[#666]" />
              <input type="text" placeholder="Type your whisper..." value={dmTexts[dmTarget.name] || ''} onChange={(e) => setDmTexts({...dmTexts, [dmTarget.name]: e.target.value})} className="w-full bg-[#08080A] border border-[#222] rounded-xl p-3 text-sm text-white outline-none focus:border-[#8B5CF6] mb-6 placeholder-[#666] font-serif" autoFocus />
              <div className="flex justify-end gap-3">
                <button onClick={() => setDmTarget(null)} className="text-sm text-[#888]">Cancel</button>
                <button onClick={sendDM} className="text-sm font-bold bg-[#8B5CF6] text-white px-5 py-2.5 rounded-xl hover:bg-[#7C3AED]">Send</button>
              </div>
            </div>
          </div>
        )}

        {isMenuOpen && (
          <div className="fixed inset-0 z-[100] flex" onClick={() => setIsMenuOpen(false)}>
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm"></div>
            <div className="relative w-72 h-full bg-[#111] border-r border-[#222] shadow-2xl p-6" onClick={e => e.stopPropagation()}>
              <div className="flex justify-between items-center mb-8">
                 <span className="font-bold text-lg text-white">Masses</span>
                 <button onClick={() => setIsMenuOpen(false)} className="text-[#888]">✕</button>
              </div>
              <div className="space-y-6">
                <div className="p-4 bg-[#08080A] border border-[#222] rounded-xl">
                  <p className="text-xs text-[#888] mb-2 font-semibold">Your Secret Key</p>
                  <div className="flex items-center gap-2">
                    <code className="text-[10px] text-[#8B5CF6] break-all block flex-1">{deviceKey}</code>
                    <button onClick={() => { if (deviceKey) { navigator.clipboard.writeText(deviceKey); alert("Key copied!"); } }} className="p-2 bg-[#8B5CF6]/10 text-[#8B5CF6] rounded-lg">
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75" /></svg>
                    </button>
                  </div>
                </div>
                <button onClick={restoreKey} className="w-full py-3 bg-[#8B5CF6]/10 text-[#8B5CF6] border border-[#8B5CF6]/30 rounded-xl font-semibold hover:bg-[#8B5CF6]/20">Restore Identity</button>
              </div>
            </div>
          </div>
        )}

        {isComposerOpen && (
          <div className="fixed inset-0 z-[100] bg-[#08080A]/95 backdrop-blur-xl overflow-y-auto">
            <div className="w-full min-h-screen max-w-[600px] mx-auto p-6 flex flex-col">
              <div className="flex justify-between items-center mb-8 flex-shrink-0">
                <span className="text-sm font-semibold text-white">Speak to the void</span>
                <button onClick={() => setIsComposerOpen(false)} className="text-[#888] text-xl p-2">✕</button>
              </div>
              
              <input type="text" placeholder="Optional Name (Anonymous by default)" maxLength={28} value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full bg-transparent border-b border-[#222] pb-3 mb-6 text-sm text-[#8B5CF6] outline-none focus:border-[#8B5CF6] placeholder-[#666] flex-shrink-0" />
              
              <textarea value={content} onChange={(e) => setContent(e.target.value)} maxLength={600} placeholder="Whisper your secret, your pain, or your truth. No one will ever know it was you." className="w-full min-h-[300px] bg-transparent outline-none resize-none text-2xl text-white placeholder-[#444] font-serif leading-relaxed flex-grow" autoFocus />
              
              <div className="flex justify-between items-center mt-6 border-t border-[#1C1C1E] pt-6 flex-shrink-0 pb-10">
                <span className={`text-xs ${content.length > 550 ? 'text-[#F59E0B]' : 'text-[#666]'}`}>{content.length}/600</span>
                <button onClick={submitPost} disabled={!content.trim() || !canPost} className="bg-[#8B5CF6] text-white font-bold py-3 px-8 rounded-full text-sm disabled:opacity-50 hover:bg-[#7C3AED] transition-colors">
                  {canPost ? 'Release Echo' : `Wait ${cooldown}s`}
                </button>
              </div>
            </div>
          </div>
        )}

        <style jsx global>{`
          @keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
          @keyframes slideRight { from { transform: translateX(-100%); } to { transform: translateX(0); } }
        `}</style>
      </div>
    </div>
  );
}
