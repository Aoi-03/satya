"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { formatDistanceToNow } from "date-fns";
import { AvatarWithFrame } from "../../components/AvatarWithFrame";

// Adjust these to match your actual API base URL config if necessary
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

type Post = {
  id: string;
  content: string;
  created_at: string;
  author_id: string;
  author_username: string;
  author_name: string;
  author_avatar: string | null;
  analytics_log_id: string;
  ndvi_score: number | null;
  ndvi_delta: number | null;
  ndwi_score: number | null;
  ndwi_delta: number | null;
  sar_delta_db: number | null;
  alert_severity: string;
  region_name: string;
};

type Anomaly = {
  id: string;
  timestamp: string;
  alert_severity: string;
  ndvi_delta: number | null;
  ndwi_delta: number | null;
  sar_delta_db: number | null;
  region_name: string;
};

export default function ResearchHubPage() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [myAnomalies, setMyAnomalies] = useState<Anomaly[]>([]);
  const [loading, setLoading] = useState(true);
  
  // New Post Form State
  const [selectedAnomaly, setSelectedAnomaly] = useState<string>("");
  const [postContent, setPostContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const fetchPosts = async () => {
    try {
      const res = await fetch(`${API_BASE}/research`);
      const data = await res.json();
      if (data.success) {
        setPosts(data.posts);
      }
    } catch (err) {
      console.error("Failed to fetch posts", err);
    }
  };

  const fetchAnomalies = async () => {
    try {
      // requires credentials for the httpOnly cookie
      const res = await fetch(`${API_BASE}/research/my-anomalies`, {
        credentials: "include",
      });
      const data = await res.json();
      if (data.success) {
        setMyAnomalies(data.anomalies);
      }
    } catch (err) {
      console.error("Failed to fetch anomalies", err);
    }
  };

  useEffect(() => {
    Promise.all([fetchPosts(), fetchAnomalies()]).finally(() =>
      setLoading(false),
    );
  }, []);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAnomaly || !postContent) {
      setError("Please select an anomaly and enter your research notes.");
      return;
    }
    setSubmitting(true);
    setError("");

    try {
      const res = await fetch(`${API_BASE}/research`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          analytics_log_id: selectedAnomaly,
          content: postContent,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setPostContent("");
        setSelectedAnomaly("");
        await fetchPosts(); // Refresh feed
      } else {
        setError(data.message || "Failed to create post.");
      }
    } catch (err) {
      setError("An error occurred while creating the post.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-140px)] items-center justify-center">
        <p className="text-[rgba(200,168,75,0.7)] font-bold tracking-widest uppercase">Loading Research Hub...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 pb-24">
      <div className="mb-8">
        <h1 className="text-2xl font-bold font-display uppercase tracking-widest text-[#c8a84b]">
          Research Hub
        </h1>
        <p className="text-sm text-[rgba(200,168,75,0.7)] mt-1">
          Share your geospatial findings and collaborate with other analysts.
        </p>
      </div>

      {/* ── CREATE POST ── */}
      <div className="mb-10 rounded-lg border border-[rgba(200,168,75,0.2)] bg-[#111] p-5 shadow-[0_4px_20px_rgba(0,0,0,0.5)]">
        <h2 className="mb-4 text-lg font-bold text-[#f0e6c8]">Publish Finding</h2>
        <form onSubmit={handleCreatePost} className="flex flex-col gap-4">
          <div>
            <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-[rgba(200,168,75,0.7)]">
              Select Anomaly to Report
            </label>
            <select
              value={selectedAnomaly}
              onChange={(e) => setSelectedAnomaly(e.target.value)}
              className="w-full rounded border border-[rgba(200,168,75,0.3)] bg-black px-3 py-2 text-sm text-[#f0e6c8] outline-none focus:border-[#c8a84b]"
            >
              <option value="">-- Choose a recent anomaly --</option>
              {myAnomalies.map((anom) => (
                <option key={anom.id} value={anom.id}>
                  {anom.region_name} - {new Date(anom.timestamp).toLocaleDateString()} ({anom.alert_severity})
                </option>
              ))}
            </select>
            {myAnomalies.length === 0 && (
              <p className="mt-2 text-xs text-red-400">
                You have no recently detected anomalies to report on. Go to the dashboard to scan a region.
              </p>
            )}
          </div>
          <div>
            <label className="block mb-2 text-xs font-bold uppercase tracking-wider text-[rgba(200,168,75,0.7)]">
              Research Notes
            </label>
            <textarea
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="Describe your findings, possible causes, and recommendations..."
              className="w-full rounded border border-[rgba(200,168,75,0.3)] bg-black px-3 py-2 text-sm text-[#f0e6c8] outline-none focus:border-[#c8a84b] min-h-[100px]"
            />
          </div>
          
          {error && <p className="text-xs text-red-500 font-bold">{error}</p>}
          
          <button
            type="submit"
            disabled={submitting || myAnomalies.length === 0}
            className="self-end rounded bg-[rgba(200,168,75,0.2)] px-6 py-2 text-xs font-bold uppercase tracking-widest text-[#c8a84b] transition-colors hover:bg-[rgba(200,168,75,0.3)] disabled:opacity-50"
          >
            {submitting ? "Publishing..." : "Publish"}
          </button>
        </form>
      </div>

      {/* ── COMMUNITY FEED ── */}
      <div className="flex flex-col gap-6">
        <h2 className="text-lg font-bold text-[#c8a84b] border-b border-[rgba(200,168,75,0.2)] pb-2 mb-2">
          Community Feed
        </h2>
        {posts.length === 0 ? (
          <p className="text-sm text-[rgba(200,168,75,0.5)]">No research posts yet. Be the first to share your findings!</p>
        ) : (
          posts.map((post) => (
            <div
              key={post.id}
              className="rounded-lg border border-[rgba(200,168,75,0.15)] bg-[#0a0a0a] p-5 shadow-lg flex gap-4"
            >
              <div className="shrink-0">
                <AvatarWithFrame
                  avatarSrc={post.author_avatar || "/user-profile/user-profile/default-avatar.webp"}
                  frameSrc="/user-profile/user-profile/default-avatar-frame.webp"
                  innerSize={40}
                />
              </div>
              <div className="flex-1">
                <div className="mb-2 flex items-baseline justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#f0e6c8]">{post.author_name}</span>
                    <span className="text-xs text-[rgba(200,168,75,0.6)]">@{post.author_username}</span>
                  </div>
                  <span className="text-xs text-[rgba(200,168,75,0.5)]">
                    {formatDistanceToNow(new Date(post.created_at), { addSuffix: true })}
                  </span>
                </div>
                <p className="mb-4 text-sm text-[#e0d6b8] whitespace-pre-wrap">{post.content}</p>
                
                {/* Visual Summary Card */}
                <div className="rounded border border-[rgba(200,168,75,0.3)] bg-black/50 p-3">
                  <div className="mb-2 flex items-center justify-between border-b border-[rgba(200,168,75,0.1)] pb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#c8a84b]">
                      Region: {post.region_name}
                    </span>
                    <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded ${
                      post.alert_severity === 'critical' ? 'bg-red-900/50 text-red-400 border border-red-500/30' :
                      post.alert_severity === 'medium' ? 'bg-orange-900/50 text-orange-400 border border-orange-500/30' :
                      post.alert_severity === 'low' ? 'bg-yellow-900/50 text-yellow-400 border border-yellow-500/30' :
                      'bg-gray-800 text-gray-400'
                    }`}>
                      {post.alert_severity}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-[10px] uppercase text-[rgba(200,168,75,0.5)]">NDVI Shift</p>
                      <p className={`text-sm font-bold ${post.ndvi_delta && post.ndvi_delta < -0.15 ? 'text-red-400' : 'text-green-400'}`}>
                        {post.ndvi_delta ? (post.ndvi_delta > 0 ? '+' : '') + post.ndvi_delta.toFixed(3) : 'N/A'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-[rgba(200,168,75,0.5)]">NDWI Shift</p>
                      <p className={`text-sm font-bold ${post.ndwi_delta && post.ndwi_delta < -0.20 ? 'text-orange-400' : 'text-[#f0e6c8]'}`}>
                        {post.ndwi_delta ? (post.ndwi_delta > 0 ? '+' : '') + post.ndwi_delta.toFixed(3) : 'N/A'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase text-[rgba(200,168,75,0.5)]">SAR ΔdB</p>
                      <p className={`text-sm font-bold ${post.sar_delta_db && post.sar_delta_db < -3.0 ? 'text-red-400' : 'text-[#f0e6c8]'}`}>
                        {post.sar_delta_db ? post.sar_delta_db.toFixed(2) + ' dB' : 'N/A'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
