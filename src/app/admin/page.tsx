'use client';
import { useState, useEffect } from 'react';

export default function AdminDashboard() {
  const [password, setPassword] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [posts, setPosts] = useState<any[]>([]);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch(`/api/admin?password=${password}`);
      if (res.ok) {
        const data = await res.json();
        setPosts(data.posts);
        setIsAuthenticated(true);
        sessionStorage.setItem('masses_admin_auth', password);
      } else {
        setError('Incorrect password.');
      }
    } catch (err) {
      setError('Failed to connect.');
    }
  };

  const fetchPosts = async () => {
    const savedAuth = sessionStorage.getItem('masses_admin_auth');
    if (!savedAuth) return;
    try {
      const res = await fetch(`/api/admin?password=${savedAuth}`);
      if (res.ok) {
        const data = await res.json();
        setPosts(data.posts);
        setIsAuthenticated(true);
      }
    } catch (err) {}
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  const deletePost = async (postId: string) => {
    if (!confirm('Delete this Echo permanently?')) return;
    const savedAuth = sessionStorage.getItem('masses_admin_auth');
    try {
      const res = await fetch(`/api/admin?password=${savedAuth}&postId=${postId}`, { method: 'DELETE' });
      if (res.ok) {
        setPosts(posts.filter(p => p.id !== postId));
      } else {
        alert('Failed to delete.');
      }
    } catch (err) {}
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#08080A] flex items-center justify-center p-4">
        <form onSubmit={handleLogin} className="w-full max-w-sm bg-[#111] border border-[#222] p-8 rounded-2xl">
          <h1 className="text-2xl font-bold text-white mb-6 text-center">Admin Access</h1>
          <input 
            type="password" 
            placeholder="Enter Admin Password" 
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-[#08080A] border border-[#222] rounded-xl p-3 text-white outline-none focus:border-[#8B5CF6] mb-4"
          />
          {error && <p className="text-red-500 text-sm mb-4">{error}</p>}
          <button type="submit" className="w-full bg-[#8B5CF6] text-white font-bold py-3 rounded-xl">Enter Dashboard</button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#08080A] text-[#E5E5E5] p-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex justify-between items-center mb-8 pb-4 border-b border-[#1C1C1E]">
          <h1 className="text-2xl font-bold text-white">Moderation Panel</h1>
          <button onClick={() => { sessionStorage.removeItem('masses_admin_auth'); setIsAuthenticated(false); }} className="text-sm text-[#888]">Log Out</button>
        </div>
        <div className="space-y-4">
          {posts.map(post => (
            <div key={post.id} className="p-5 bg-[#111] border border-[#222] rounded-2xl flex justify-between gap-4">
              <div>
                <p className="text-xs text-[#888] mb-2">{post.displayName} • {new Date(post.createdAt).toLocaleString()}</p>
                <p className="text-[15px] font-serif">{post.content}</p>
              </div>
              <button onClick={() => deletePost(post.id)} className="bg-red-500/10 text-red-500 px-4 py-2 rounded-lg font-semibold text-sm h-fit">Delete</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}