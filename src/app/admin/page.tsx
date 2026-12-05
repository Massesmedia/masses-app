'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminDashboard() {
  const [password, setPassword] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [posts, setPosts] = useState<any[]>([]);
  const [error, setError] = useState('');

  // Check if password was saved in this session already
  useEffect(() => {
    const savedAuth = sessionStorage.getItem('masses_admin_auth');
    if (savedAuth) {
      setPassword(savedAuth);
      setIsAuthenticated(true);
      fetchPosts(savedAuth);
    }
  }, []);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    fetch(`/api/admin?password=${password}`)
      .then(res => {
        if (res.ok) return res.json();
        throw new Error('Invalid Password');
      })
      .then(data => {
        setPosts(data.posts);
        setIsAuthenticated(true);
        sessionStorage.setItem('masses_admin_auth', password);
      })
      .catch(() => setError('Incorrect password.'));
  };

  const fetchPosts = async (pwd: string) => {
    const res = await fetch(`/api/admin?password=${pwd}`);
    if (res.ok) {
      const data = await res.json();
      setPosts(data.posts);
    }
  };

  const deletePost = async (postId: string) => {
    if (!confirm('Are you sure you want to permanently delete this Echo?')) return;
    
    const res = await fetch(`/api/admin?password=${password}&postId=${postId}`, {
      method: 'DELETE',
    });

    if (res.ok) {
      setPosts(posts.filter(p => p.id !== postId));
    } else {
      alert('Failed to delete.');
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#08080A] flex items-center justify-center p-4 font-sans">
        <form onSubmit={handleLogin} className="w-full max-w-sm bg-[#111] border border-[#222] p-8 rounded-2xl shadow-2xl">
          <h1 className="text-2xl font-bold text-white mb-6 text-center">Admin Access</h1>
          <input 
            type="password" 
            placeholder="Enter Admin Password" 
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-[#08080A] border border-[#222] rounded-xl p-3 text-white outline-none focus:border-[#8B5CF6] mb-4"
          />
          {error && <p className="text-red-500 text-sm mb-4">{error}</p>}
          <button type="submit" className="w-full bg-[#8B5CF6] text-white font-bold py-3 rounded-xl hover:bg-[#7C3AED]">
            Enter Dashboard
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#08080A] text-[#E5E5E5] font-sans p-6">
      <div className="max-w-4xl mx-auto">
        <header className="flex justify-between items-center mb-8 border-b border-[#1C1C1E] pb-4">
          <h1 className="text-2xl font-bold text-white">Blind Moderator Dashboard</h1>
          <button onClick={() => { sessionStorage.removeItem('masses_admin_auth'); setIsAuthenticated(false); }} className="text-sm text-[#888] hover:text-white">
            Log Out
          </button>
        </header>

        <div className="space-y-4">
          {posts.length === 0 ? (
            <p className="text-center text-[#888] mt-10">No posts found in the database.</p>
          ) : (
            posts.map(post => (
              <div key={post.id} className="p-5 bg-[#111] border border-[#222] rounded-2xl flex justify-between items-start gap-4">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-sm font-bold text-white">{post.displayName}</span>
                    <span className="text-xs text-[#666]">{new Date(post.createdAt).toLocaleString()}</span>
                    <span className="text-[10px] bg-[#222] text-[#888] px-2 py-0.5 rounded">ID: {post.id.slice(0,8)}</span>
                  </div>
                  <p className="text-[15px] font-serif text-[#E5E5E5]">{post.content}</p>
                  <p className="text-xs text-[#666] mt-2">{post.comments.length} replies</p>
                </div>
                <button 
                  onClick={() => deletePost(post.id)}
                  className="bg-red-500/10 text-red-500 hover:bg-red-500/20 px-4 py-2 rounded-lg font-semibold text-sm transition-colors flex-shrink-0"
                >
                  Delete
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}