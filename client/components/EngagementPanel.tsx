import React, { useEffect, useState } from "react";
import { MessageSquare, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { Button } from "./ui/button";

interface EngagementPanelProps {
  targetType: "politician" | "vote" | "scandal";
  targetId: string;
}

interface Comment {
  id: string;
  content: string;
  created_at: string;
  likes: number;
  dislikes: number;
  user: {
    id: string;
    name: string;
    avatar?: string;
  };
}

export function EngagementPanel({ targetType, targetId }: EngagementPanelProps) {
  const [likes, setLikes] = useState(0);
  const [dislikes, setDislikes] = useState(0);
  const [userVote, setUserVote] = useState<"like" | "dislike" | null>(null);
  
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [loadingObj, setLoadingObj] = useState(true);

  // Authentication check
  const authToken = localStorage.getItem("authToken");
  let authUser: any = null;
  try {
    const raw = localStorage.getItem("authUser");
    if (raw) authUser = JSON.parse(raw);
  } catch {}

  const fetchEngagement = async () => {
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;

      const res = await fetch(`/api/engagement/reactions/${targetType}/${targetId}`, { headers });
      const data = await res.json();
      if (res.ok) {
        setLikes(data.likes || 0);
        setDislikes(data.dislikes || 0);
        setUserVote(data.userVote || null);
      }
    } catch (err) {
      console.error("Error fetching reactions:", err);
    }
  };

  const fetchComments = async () => {
    try {
      const res = await fetch(`/api/engagement/comments/${targetType}/${targetId}`);
      const data = await res.json();
      if (res.ok) {
        setComments(data.comments || []);
      }
    } catch (err) {
      console.error("Error fetching comments:", err);
    }
  };

  useEffect(() => {
    if (!targetId) return;
    setLoadingObj(true);
    Promise.all([fetchEngagement(), fetchComments()]).finally(() => {
      setLoadingObj(false);
    });
  }, [targetType, targetId]);

  const handleVote = async (type: "like" | "dislike") => {
    if (!authToken) {
      alert("Você precisa estar logado para engajar.");
      window.location.href = "/login";
      return;
    }

    const removingVote = userVote === type;
    const bodyArgs = { targetType, targetId, type };

    try {
      const res = await fetch(`/api/engagement/reaction`, {
        method: removingVote ? "DELETE" : "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`
        },
        body: JSON.stringify(bodyArgs)
      });
      
      if (res.ok) {
        // optimistically update UI
        if (removingVote) {
          setUserVote(null);
          if (type === "like") setLikes(l => l - 1);
          if (type === "dislike") setDislikes(d => d - 1);
        } else {
          if (userVote === "like") setLikes(l => l - 1);
          if (userVote === "dislike") setDislikes(d => d - 1);
          setUserVote(type);
          if (type === "like") setLikes(l => l + 1);
          if (type === "dislike") setDislikes(d => d + 1);
        }
      }
    } catch (err) {
      console.error("Failed to vote:", err);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      alert("Você precisa estar logado para comentar.");
      window.location.href = "/login";
      return;
    }
    if (!newComment.trim()) return;

    try {
      const res = await fetch(`/api/engagement/comment`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${authToken}`
        },
        body: JSON.stringify({ targetType, targetId, content: newComment })
      });
      if (res.ok) {
        setNewComment("");
        fetchComments(); // Reload them
      }
    } catch (err) {
      console.error("Failed to post comment:", err);
    }
  };

  if (loadingObj) return <div className="animate-pulse h-12 bg-muted/20 rounded-md"></div>;

  return (
    <div className="space-y-6 mt-8 p-6 bg-card border border-border shadow-sm rounded-xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold">Voz da População</h3>
          <p className="text-sm text-muted-foreground mt-1">Como você avalia o impacto destas ações na sociedade?</p>
        </div>
        
        <div className="flex items-center gap-3 bg-secondary/30 p-2 rounded-lg border border-border/50">
          <button 
            onClick={() => handleVote("like")}
            className={`flex items-center gap-2 px-4 py-2 rounded-md font-medium transition-all ${userVote === 'like' ? 'bg-emerald-500/20 text-emerald-400' : 'hover:bg-secondary text-muted-foreground'}`}
          >
            <ThumbsUp className="w-4 h-4" />
            <span>Aprova ({likes})</span>
          </button>
          
          <div className="w-px h-6 bg-border/60"></div>
          
          <button 
            onClick={() => handleVote("dislike")}
            className={`flex items-center gap-2 px-4 py-2 rounded-md font-medium transition-all ${userVote === 'dislike' ? 'bg-destructive/20 text-destructive' : 'hover:bg-secondary text-muted-foreground'}`}
          >
            <ThumbsDown className="w-4 h-4" />
            <span>Reprova ({dislikes})</span>
          </button>
        </div>
      </div>

      <div className="h-px bg-border/40 w-full my-6"></div>

      <div className="space-y-5">
        <h4 className="flex items-center gap-2 font-semibold text-foreground/90">
          <MessageSquare className="w-5 h-5 text-primary" /> 
          Comentários ({comments.length})
        </h4>

        {authToken ? (
          <form onSubmit={handlePostComment} className="flex gap-3 items-end">
            <div className="flex-1">
              <textarea 
                value={newComment}
                onChange={e => setNewComment(e.target.value)}
                placeholder="Qual sua opinião justificável sobre isso?"
                className="w-full min-h-[80px] p-3 rounded-lg border border-border bg-secondary/20 focus:outline-none focus:ring-2 focus:ring-primary/60 resize-y text-sm"
              />
            </div>
            <Button type="submit" disabled={!newComment.trim()}>Comentar</Button>
          </form>
        ) : (
          <div className="bg-secondary/40 border border-border p-4 rounded-lg flex items-center justify-between relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-r from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
            <p className="text-sm font-medium z-10">Crie ou entre na sua conta para participar do debate.</p>
            <Button variant="outline" size="sm" onClick={() => window.location.href = "/login"} className="z-10">Entrar p/ Comentar</Button>
          </div>
        )}

        <div className="space-y-4 pt-4">
          {comments.map((comment) => (
            <div key={comment.id} className="p-4 rounded-lg bg-secondary/10 border border-border/50 hover:bg-secondary/20 transition-colors">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center font-bold text-primary text-xs">
                    {(comment.user?.name || "?").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <span className="font-semibold text-sm">{comment.user?.name}</span>
                    <span className="text-xs text-muted-foreground ml-2">
                      {new Date(comment.created_at).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                </div>
              </div>
              <p className="text-sm text-foreground/80 leading-relaxed font-sans">{comment.content}</p>
            </div>
          ))}
          
          {comments.length === 0 && (
            <p className="text-center text-sm text-muted-foreground py-10 bg-secondary/5 rounded-lg border border-dashed border-border/60">
              Seja o primeiro a deixar uma opinião sobre isso.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
