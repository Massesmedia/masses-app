'use client';
import { useState, useEffect, useRef } from 'react';

type Comment = { id: string; displayName: string; content: string; gifUrl: string | null; likes: number; createdAt: string };
type Post = { id: string; displayName: string; content: string; gifUrl: string | null; authorKey: string | null; likes: number; createdAt: string; comments: Comment[] };
type DirectMessage = { id: string; senderKey: string; receiverKey: string; content: string; createdAt: string };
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

const getStripColor = (name: string) => {
  const colors = ['bg-[#FF416C]', 'bg-[#00B4DB]', 'bg-[#8E2DE2]', 'bg-[#11998e]', 'bg-[#FC5C7D]', 'bg-[#F2994A]', 'bg-[#8B5CF6]'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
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
  }, [sort, tab, searchQuery, deviceKey, viewingProfile]);

  const fetchPosts = async () => {
    setIsLoading(true);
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
    await fetch('/api/inbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senderKey: deviceKey, receiverKey: dmTarget.authorKey, content: `[${nameToUse}] ${dmTexts[dmTarget.name]}` }) });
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
    if (!amplifyTarget) return;
    let shareText = amplifyTarget.content;
    const nameStr = amplifyName.trim() ? `${amplifyName.trim()}: ` : '';
    if (amplifyText.trim()) {
      shareText = `"${nameStr}${amplifyText.trim()}"\n\n— Regarding this Echo:\n"${amplifyTarget.content}"`;
    }
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Masses', text: shareText, url: window.location.origin });
      } else {
        await navigator.clipboard.writeText(`${shareText}\n\nRead more on Masses: ${window.location.origin}`);
        alert("Copied to clipboard!");
      }
    } catch (err) {}
    setAmplifyTarget(null); setAmplifyText(''); setAmplifyName('');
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
    <div className="max-w-[600px] mx-auto min-h-screen pb-24 bg-[#050505] text-[#E5E7EB] font-mono selection:bg-[#8B5CF6]/30">
      
      <header className="sticky top-0 bg-[#050505]/90 backdrop-blur-xl border-b border-[#1A1A1D] p-4 flex justify-between items-center z-40">
        <div className="flex items-center gap-3">
          {viewingProfile || (tab === 'inbox' && activeChat) ? (
            <button onClick={() => { setViewingProfile(null); setActiveChat(null); }} className="text-[#6B7280] hover:text-white flex items-center gap-2 font-bold tracking-widest text-xs uppercase">← Back</button>
          ) : (
            <>
              <button onClick={() => setIsMenuOpen(true)} className="text-[#6B7280] hover:text-white p-2 -ml-2">
                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" /></svg>
              </button>
              <Logo className="w-6 h-6 rounded" />
              <span className="text-sm font-bold tracking-[0.3em] text-white">MASSES</span>
            </>
          )}
        </div>
        {tab === 'feed' && !viewingProfile && (
          <button onClick={() => setSort(sort === 'new' ? 'hot' : 'new')} className="text-[10px] font-bold tracking-widest text-[#6B7280] hover:text-white uppercase"> {sort === 'new' ? '[NEW]' : '[HOT]'}</button>
        )}
      </header>

      <main>
        {viewingProfile ? (
          <div className="pb-10 relative">
            {viewingProfile.authorKey !== deviceKey && viewingProfile.authorKey !== 'me' && (
              <button onClick={() => setDmTarget(viewingProfile)} className="absolute top-4 right-4 p-3 bg-[#111] border border-[#222] rounded hover:border-[#8B5CF6] z-10">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 text-[#6B7280]"><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" /></svg>
              </button>
            )}
            <div className="p-8 border-b border-[#1A1A1D] bg-[#0A0A0B]">
              <div className="flex items-start gap-4 mb-2">
                <div className={`w-2 h-12 rounded-full ${getStripColor(viewingProfile.name)}`} />
                <div>
                  <h2 className="text-xl font-bold text-white tracking-wide uppercase">{viewingProfile.name}</h2>
                  <div className="flex items-center gap-2 mt-1">
                    <p className="text-[10px] text-[#6B7280] tracking-widest uppercase">ID: {viewingProfile.authorKey.slice(0,8)}</p>
                    {checkVerification(viewingProfile.authorKey) && (
                      <span className="text-[10px] text-[#8B5CF6] border border-[#8B5CF6]/30 px-1.5 py-0.5 rounded uppercase font-bold">Verified</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className="flex border-b border-[#1A1A1D]">
              <button onClick={() => setProfileTab('echoes')} className={`flex-1 py-4 text-[10px] font-bold tracking-widest uppercase ${profileTab === 'echoes' ? 'text-white border-b-2 border-white' : 'text-[#6B7280]'}`}>Echoes ({viewingProfile.posts.length})</button>
              <button onClick={() => setProfileTab('whispers')} className={`flex-1 py-4 text-[10px] font-bold tracking-widest uppercase ${profileTab === 'whispers' ? 'text-white border-b-2 border-white' : 'text-[#6B7280]'}`}>Whispers ({viewingProfile.replies.length})</button>
            </div>
            <div className="p-4 space-y-6">
              {profileTab === 'echoes' ? (
                viewingProfile.posts.length === 0 ? <p className="text-center text-[#6B7280] text-xs tracking-widest mt-10">NO ECHOES FOUND.</p> :
                viewingProfile.posts.map(p => (<div key={p.id} className="pl-4 border-l border-[#1A1A1D]"><p className="text-[15px] mb-2 text-[#E5E7EB]">{p.content}</p><span className="text-[10px] text-[#6B7280]">{timeAgo(p.createdAt)}</span></div>))
              ) : (
                viewingProfile.replies.length === 0 ? <p className="text-center text-[#6B7280] text-xs tracking-widest mt-10">NO WHISPERS FOUND.</p> :
                viewingProfile.replies.map((r, i) => (<div key={i} className="pl-4 border-l border-[#1A1A1D]"><p className="text-[15px] mb-2 text-[#E5E7EB]">"{r.content}"</p><span className="text-[10px] text-[#6B7280]">{timeAgo(r.createdAt)}</span></div>))
              )}
            </div>
          </div>
        ) : isLoading ? (
          <div className="p-5 space-y-6">{[1,2,3].map(i => <div key={i} className="animate-pulse border-l border-[#1A1A1D] pl-4"><div className="h-3 w-24 bg-[#1A1A1D] rounded mb-4"></div><div className="h-4 w-full bg-[#1A1A1D] rounded mb-2"></div><div className="h-4 w-2/3 bg-[#1A1A1D] rounded"></div></div>)}</div> 
        ) : tab === 'search' ? (
          <div className="p-4 space-y-6">
            <input type="text" placeholder="SEARCH..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full bg-[#111] border border-[#222] rounded p-4 text-white text-sm tracking-widest outline-none focus:border-[#8B5CF6] placeholder-[#4B5563]" />
            <div>
              <h3 className="text-[10px] font-bold tracking-widest text-[#6B7280] mb-3 uppercase">Trending</h3>
              <div className="flex flex-wrap gap-2">
                {trendingTags.map(t => (<button key={t.tag} onClick={() => setSearchQuery(t.tag)} className="px-3 py-1.5 bg-[#111] border border-[#222] rounded text-[10px] font-bold tracking-widest text-[#9CA3AF] hover:text-white uppercase">{t.tag} [{t.count}]</button>))}
              </div>
            </div>
          </div>
        ) : tab === 'inbox' ? (
          <div className="flex flex-col h-[calc(100vh-140px)] relative">
            {!activeChat ? (
              <div className="p-4 space-y-2 overflow-y-auto">
                <h2 className="text-[10px] font-bold tracking-widest text-[#6B7280] uppercase mb-4">Active Whispers</h2>
                {Object.values(inboxMessages.filter(m => m.senderKey === deviceKey).reduce((acc: any, msg) => {
                  const partner = msg.receiverKey;
                  if (!acc[partner]) acc[partner] = { partner, lastMsg: msg };
                  return acc;
                }, {})).length === 0 ? (
                  <div className="text-center text-[#6B7280] text-xs tracking-widest mt-10">NO OUTGOING WHISPERS.</div>
                ) : (
                  Object.values(inboxMessages.filter(m => m.senderKey === deviceKey).reduce((acc: any, msg) => {
                    const partner = msg.receiverKey;
                    if (!acc[partner]) acc[partner] = { partner, lastMsg: msg };
                    return acc;
                  }, {})).map((chat: any) => (
                    <div key={chat.partner} onClick={() => setActiveChat(chat.partner)} className="p-4 bg-[#0A0A0B] border border-[#1A1A1D] rounded cursor-pointer hover:border-[#8B5CF6] transition-all flex items-center gap-3">
                      <div className={`w-2 h-8 rounded-full ${getStripColor(chat.partner)}`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-bold text-white tracking-widest uppercase">ANON_{chat.partner.slice(0,4)}</p>
                        <p className="text-xs text-[#6B7280] truncate mt-1">{chat.lastMsg.content}</p>
                      </div>
                      <span className="text-[9px] text-[#4B5563]">{timeAgo(chat.lastMsg.createdAt)}</span>
                    </div>
                  ))
                )}
              </div>
            ) : (
              <div className="flex flex-col flex-1 relative bg-[#050505]">
                <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-20">
                  {inboxMessages.filter(m => (m.senderKey === activeChat && m.receiverKey === deviceKey) || (m.receiverKey === activeChat && m.senderKey === deviceKey)).slice().reverse().map(msg => {
                    const isMe = msg.senderKey === deviceKey;
                    return (
                      <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                        <span className="text-[9px] text-[#4B5563] mb-1 px-1 tracking-widest uppercase">{isMe ? 'TX_OUT' : 'RX_IN'}</span>
                        <div className={`max-w-[85%] p-3 border ${isMe ? 'bg-[#111] border-[#8B5CF6]/30 text-[#E5E7EB]' : 'bg-[#0A0A0B] border-[#222] text-[#9CA3AF]'}`}>
                          <p className="text-[14px] font-mono leading-relaxed">{msg.content}</p>
                        </div>
                        <span className="text-[9px] text-[#4B5563] mt-1 px-1">{timeAgo(msg.createdAt)}</span>
                      </div>
                    )
                  })}
                  <div ref={chatEndRef} />
                </div>

                <div className="absolute bottom-0 left-0 right-0 p-3 bg-[#050505] border-t border-[#1A1A1D]">
                  <div className="flex gap-2">
                    <input type="text" placeholder="> ENTER MESSAGE..." onChange={(e) => setDmTexts({...dmTexts, 'reply': e.target.value})} className="flex-1 bg-transparent border-b border-[#222] px-2 py-2 text-sm text-[#E5E7EB] outline-none focus:border-[#8B5CF6] placeholder-[#4B5563] font-mono" />
                    <button onClick={() => {
                       if (dmTexts['reply']?.trim()) {
                         fetch('/api/inbox', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ senderKey: deviceKey, receiverKey: activeChat, content: dmTexts['reply'] })});
                         setDmTexts({...dmTexts, 'reply': ''});
                         setTimeout(fetchInbox, 1000);
                       }
                    }} className="text-[10px] font-bold bg-[#8B5CF6]/10 text-[#8B5CF6] px-4 rounded border border-[#8B5CF6]/30 hover:bg-[#8B5CF6]/20 uppercase tracking-widest">Send</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : posts.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-20 text-center mt-10"><Logo className="w-16 h-16 mb-6 opacity-20" /><p className="text-[#4B5563] text-xs tracking-widest uppercase">No echoes in the void.</p></div>
        ) : posts.map((post) => {
            const isOpen = openThreads.has(post.id);
            const stripColor = getStripColor(post.displayName);
            return (
              <div key={post.id} className="p-4 border-b border-[#1A1A1D] flex gap-4 hover:bg-[#0A0A0B]/50 transition-colors">
                <div onClick={() => openProfile(post.displayName, post.authorKey || 'unknown')} className={`w-1.5 h-auto rounded-full ${stripColor} cursor-pointer`} />
                
                <div className="flex-1 min-w-0">
                  <div onClick={() => openProfile(post.displayName, post.authorKey || 'unknown')} className="flex justify-between items-center mb-2 cursor-pointer">
                    <span className="truncate flex items-center gap-2 text-[11px] font-bold tracking-widest text-[#9CA3AF] uppercase">
                      {post.displayName}
                      {checkVerification(post.authorKey || 'unknown') && (<span className="text-[9px] text-[#8B5CF6] border border-[#8B5CF6]/30 px-1 rounded">VERIFIED</span>)}
                    </span>
                    <span className="text-[10px] text-[#4B5563]">{timeAgo(post.createdAt)}</span>
                  </div>
                  
                  <p className="text-[15px] mb-4 whitespace-pre-wrap leading-relaxed text-[#E5E7EB] font-mono">{post.content}</p>
                  
                  <div className="flex items-center gap-6">
                    <button onClick={() => toggleThread(post.id)} className={`flex items-center gap-2 text-xs ${isOpen ? 'text-[#8B5CF6]' : 'text-[#6B7280] hover:text-white'}`}>
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.076-4.076a1.526 1.526 0 011.037-.443 48.282 48.282 0 005.68-.494c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" /></svg>
                      {post.comments.length}
                    </button>
                    <button onClick={() => handleLikePost(post.id)} className={`flex items-center gap-2 text-xs ${likedPosts.has(post.id) ? 'text-[#8B5CF6]' : 'text-[#6B7280] hover:text-white'}`}>
                      <svg xmlns="http://www.w3.org/2000/svg" fill={likedPosts.has(post.id) ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" /></svg>{post.likes}
                    </button>
                    <button onClick={() => setAmplifyTarget(post)} className="flex items-center gap-2 text-xs text-[#6B7280] hover:text-white">
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5"><path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" /></svg>
                    </button>
                  </div>
                  
                  {isOpen && (
                    <div className="mt-4 space-y-4 pl-4 border-l border-[#1A1A1D]">
                      {post.comments.map(c => (
                        <div key={c.id} className="flex flex-col">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] text-[#9CA3AF] font-bold tracking-widest uppercase">{c.displayName}</span>
                            <div className="flex items-center gap-3">
                              <button onClick={() => setReplyingTo({ id: post.id, name: c.displayName })} className="text-[9px] text-[#6B7280] hover:text-white uppercase tracking-widest">Reply</button>
                              <button onClick={() => handleLikeComment(c.id)} className={`flex items-center gap-1 text-[9px] ${likedComments.has(c.id) ? 'text-[#8B5CF6]' : 'text-[#6B7280]'}`}>
                                <svg xmlns="http://www.w3.org/2000/svg" fill={likedComments.has(c.id) ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3 h-3"><path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" /></svg>{c.likes}
                              </button>
                            </div>
                          </div>
                          <span className="text-[13px] text-[#9CA3AF]">{c.content}</span>
                        </div>
                      ))}
                      
                      <div className="flex flex-col gap-2 mt-4">
                        {replyingTo && replyingTo.id === post.id && (
                          <div className="flex justify-between items-center text-[10px] text-[#8B5CF6] bg-[#8B5CF6]/10 p-2 border border-[#8B5CF6]/20">REPLYING TO @{replyingTo.name}<button onClick={() => setReplyingTo(null)} className="text-[#6B7280]">✕</button></div>
                        )}
                        <input type="text" placeholder="NAME (OPTIONAL)" value={whisperNames[post.id] || ''} onChange={(e) => setWhisperNames({ ...whisperNames, [post.id]: e.target.value })} className="w-full bg-transparent border-b border-[#1A1A1D] p-1 text-[10px] text-[#6B7280] outline-none focus:border-[#8B5CF6] tracking-widest" />
                        <div className="flex gap-2">
                          <input type="text" placeholder="> WHISPER..." value={replyTexts[post.id] || ''} onChange={(e) => setReplyTexts({ ...replyTexts, [post.id]: e.target.value })} className="flex-1 bg-transparent border-b border-[#1A1A1D] p-2 text-xs outline-none focus:border-[#8B5CF6] text-white placeholder-[#4B5563] font-mono" onKeyDown={(e) => e.key === 'Enter' && submitReply(post.id)} />
                          <button onClick={() => submitReply(post.id)} className="text-[10px] font-bold px-2 text-[#8B5CF6] tracking-widest uppercase">Send</button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
        })}
      </main>

      {tab === 'feed' && !viewingProfile && (
        <button onClick={() => setIsComposerOpen(true)} className="fixed bottom-24 right-6 w-12 h-12 bg-[#8B5CF6] rounded-full flex items-center justify-center shadow-[0_0_20px_rgba(139,92,246,0.3)] hover:scale-105 active:scale-95 transition-transform z-40">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5 text-black"><path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" /></svg>
        </button>
      )}

      {amplifyTarget && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => setAmplifyTarget(null)}>
          <div className="w-full max-w-[400px] bg-[#0A0A0B] border border-[#222] rounded p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-bold tracking-widest uppercase text-xs mb-4">Amplify Echo</h3>
            <div className="p-3 bg-[#050505] border-l-2 border-l-[#8B5CF6] mb-4 text-xs text-[#6B7280] font-mono">"{amplifyTarget.content}"</div>
            <input type="text" placeholder="YOUR NAME (OPTIONAL)" value={amplifyName} onChange={(e) => setAmplifyName(e.target.value)} className="w-full bg-transparent border-b border-[#222] pb-2 mb-4 text-[10px] text-[#9CA3AF] outline-none focus:border-[#8B5CF6] tracking-widest" />
            <textarea placeholder="> ADD CONTEXT..." value={amplifyText} onChange={(e) => setAmplifyText(e.target.value)} className="w-full bg-transparent border border-[#222] rounded p-3 text-xs text-white outline-none focus:border-[#8B5CF6] mb-4 resize-none font-mono" rows={3} />
            <div className="flex justify-end gap-4">
              <button onClick={() => setAmplifyTarget(null)} className="text-[10px] tracking-widest text-[#6B7280] uppercase">Cancel</button>
              <button onClick={handleAmplify} className="text-[10px] font-bold bg-[#8B5CF6] text-black px-4 py-2 rounded tracking-widest uppercase">Execute</button>
            </div>
          </div>
        </div>
      )}

      {dmTarget && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4" onClick={() => setDmTarget(null)}>
          <div className="w-full max-w-[400px] bg-[#0A0A0B] border border-[#222] rounded p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-bold tracking-widest uppercase text-xs mb-4">Direct Whisper</h3>
            <input type="text" placeholder="YOUR NAME (OPTIONAL)" value={dmName} onChange={(e) => setDmName(e.target.value)} className="w-full bg-transparent border-b border-[#222] pb-2 mb-4 text-[10px] text-[#9CA3AF] outline-none focus:border-[#8B5CF6] tracking-widest" />
            <input type="text" placeholder="> ENTER MESSAGE..." value={dmTexts[dmTarget.name] || ''} onChange={(e) => setDmTexts({...dmTexts, [dmTarget.name]: e.target.value})} className="w-full bg-transparent border border-[#222] rounded p-3 text-xs text-white outline-none focus:border-[#8B5CF6] mb-4 font-mono" autoFocus />
            <div className="flex justify-end gap-4">
              <button onClick={() => setDmTarget(null)} className="text-[10px] tracking-widest text-[#6B7280] uppercase">Cancel</button>
              <button onClick={sendDM} className="text-[10px] font-bold bg-[#8B5CF6] text-black px-4 py-2 rounded tracking-widest uppercase">Send</button>
            </div>
          </div>
        </div>
      )}

      <nav className="fixed bottom-0 left-0 right-0 max-w-[600px] mx-auto bg-[#050505]/95 backdrop-blur-xl border-t border-[#1A1A1D] flex justify-around items-center h-16 z-50 px-2">
        <button onClick={() => setTab('feed')} className={`flex flex-col items-center justify-center w-full h-full ${tab === 'feed' ? 'text-[#8B5CF6]' : 'text-[#4B5563] hover:text-[#9CA3AF]'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" /></svg>
        </button>
        <button onClick={() => setTab('search')} className={`flex flex-col items-center justify-center w-full h-full ${tab === 'search' ? 'text-[#8B5CF6]' : 'text-[#4B5563] hover:text-[#9CA3AF]'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" /></svg>
        </button>
        <button onClick={() => setTab('my-posts')} className={`flex flex-col items-center justify-center w-full h-full ${tab === 'my-posts' ? 'text-[#8B5CF6]' : 'text-[#4B5563] hover:text-[#9CA3AF]'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" /></svg>
        </button>
        <button onClick={() => setTab('inbox')} className={`flex flex-col items-center justify-center w-full h-full ${tab === 'inbox' ? 'text-[#8B5CF6]' : 'text-[#4B5563] hover:text-[#9CA3AF]'}`}>
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" /></svg>
        </button>
      </nav>

      {isMenuOpen && (
        <div className="fixed inset-0 z-[100] flex" onClick={() => setIsMenuOpen(false)}>
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm"></div>
          <div className="relative w-72 h-full bg-[#0A0A0B] border-r border-[#222] shadow-2xl p-6" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-8">
               <span className="font-bold text-sm text-white tracking-[0.3em]">MASSES</span>
               <button onClick={() => setIsMenuOpen(false)} className="text-[#6B7280]">✕</button>
            </div>
            <div className="space-y-6">
              <div className="p-4 bg-[#050505] border border-[#222]">
                <p className="text-[10px] text-[#6B7280] mb-2 font-bold tracking-widest uppercase">Device Key</p>
                <div className="flex items-center gap-2">
                  <code className="text-[10px] text-[#8B5CF6] break-all block flex-1 font-mono">{deviceKey}</code>
                  <button onClick={() => { if (deviceKey) { navigator.clipboard.writeText(deviceKey); alert("Key copied!"); } }} className="p-2 bg-[#8B5CF6]/10 text-[#8B5CF6] rounded border border-[#8B5CF6]/30">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75" /></svg>
                  </button>
                </div>
              </div>
              <button onClick={restoreKey} className="w-full py-3 bg-[#111] text-white border border-[#222] font-bold text-[10px] tracking-widest uppercase hover:border-[#8B5CF6] transition-all">Restore Key</button>
            </div>
          </div>
        </div>
      )}

      {isComposerOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#050505]">
          <div className="w-full h-full max-w-[600px] p-6 flex flex-col relative">
            <div className="flex justify-between items-center mb-8">
              <span className="text-[10px] font-bold tracking-widest text-[#6B7280] uppercase">Transmit Echo</span>
              <button onClick={() => setIsComposerOpen(false)} className="text-[#6B7280] text-xl">✕</button>
            </div>
            
            <input type="text" placeholder="IDENTIFIER (OPTIONAL)" maxLength={28} value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full bg-transparent border-b border-[#222] pb-3 mb-6 text-xs text-[#8B5CF6] outline-none focus:border-[#8B5CF6] tracking-widest placeholder-[#4B5563] font-mono" />
            
            <textarea value={content} onChange={(e) => setContent(e.target.value)} maxLength={600} placeholder="Speak into the void..." className="w-full flex-1 bg-transparent outline-none resize-none text-xl text-white placeholder-[#4B5563] font-mono leading-relaxed" autoFocus />
            
            <div className="flex justify-between items-center mt-6 border-t border-[#1A1A1D] pt-6">
              <span className={`text-[10px] ${content.length > 550 ? 'text-[#F59E0B]' : 'text-[#4B5563]'} tracking-widest`}>{content.length}/600</span>
              <button onClick={submitPost} disabled={!content.trim() || !canPost} className="bg-[#8B5CF6] text-black font-bold py-3 px-8 rounded text-[10px] tracking-widest uppercase disabled:opacity-50 hover:bg-[#7C3AED] transition-colors">
                {canPost ? 'Transmit' : `Wait ${cooldown}s`}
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
  );
}
