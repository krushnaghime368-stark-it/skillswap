import { ArrowRight, BookOpen, GraduationCap, MessageCircle, Repeat2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Brand } from '../ui';

const categories = ['Design', 'Technology', 'Languages', 'Business', 'Writing', 'Wellness'];

export function LandingPage() {
  return (
    <main className="landing-page">
      <header className="landing-header">
        <Link to="/" aria-label="SkillSwap home"><Brand /></Link>
        <nav aria-label="Public navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#categories">Skill areas</a>
          <Link className="btn secondary" to="/login">Sign in</Link>
          <Link className="btn primary" to="/register">Get started</Link>
        </nav>
      </header>

      <section className="landing-hero">
        <div className="landing-copy">
          <span className="eyebrow">A community built around learning</span>
          <h1>Share what you know.<br /><span>Learn what you love.</span></h1>
          <p>Meet people who want to trade skills, make steady progress, and learn from each other.</p>
          <div className="landing-actions">
            <Link className="btn primary" to="/register">Explore SkillSwap <ArrowRight size={16} /></Link>
            <Link className="btn secondary" to="/register">Start teaching</Link>
          </div>
          <div className="landing-note"><span className="landing-note-icon"><Repeat2 size={16} /></span> One useful skill can start a lasting exchange.</div>
        </div>
        <div className="landing-preview" aria-label="Skill exchange overview">
          <div className="preview-top"><span className="preview-dot" /><span>Skill exchange</span><span className="preview-status">Ready to connect</span></div>
          <div className="preview-people">
            <div className="preview-person preview-person-teach"><span className="preview-avatar">A</span><small>Can teach</small><strong>Product design</strong><span className="preview-tag">Design systems</span></div>
            <div className="preview-swap"><Repeat2 size={18} /></div>
            <div className="preview-person"><span className="preview-avatar preview-avatar-muted">J</span><small>Wants to learn</small><strong>Web development</strong><span className="preview-tag">React basics</span></div>
          </div>
          <div className="preview-foot"><span>Find a partner with complementary skills</span><ArrowRight size={16} /></div>
        </div>
      </section>

      <section className="landing-categories" id="categories">
        <div><span className="eyebrow">Explore your interests</span><h2>Good things to learn, in every direction.</h2></div>
        <div className="category-list">{categories.map((category) => <span key={category}>{category}</span>)}</div>
      </section>

      <section className="landing-steps" id="how-it-works">
        <div className="landing-section-heading"><span className="eyebrow">Simple by design</span><h2>Learning works better together.</h2><p>Bring your skills and curiosity. SkillSwap helps you find the next step.</p></div>
        <div className="landing-step-grid">
          <article><span className="step-icon"><GraduationCap size={19} /></span><small>01</small><h3>Share a skill</h3><p>List what you can teach and the experience you bring.</p></article>
          <article><span className="step-icon"><BookOpen size={19} /></span><small>02</small><h3>Find a good match</h3><p>Explore people whose skills connect with what you want to learn.</p></article>
          <article><span className="step-icon"><MessageCircle size={19} /></span><small>03</small><h3>Learn by exchanging</h3><p>Set up a session, share notes, and make progress together.</p></article>
        </div>
      </section>

      <footer className="landing-footer"><Brand /><span>Learning is better when it goes both ways.</span><Link to="/register">Create your account <ArrowRight size={14} /></Link></footer>
    </main>
  );
}
