import { ArrowUpRight, Braces, Globe2, Laptop, Check, Minus } from 'lucide-react';
export function ConnectionArt({ enabled }) {
  return (
    <div className={`connection-art ${enabled ? 'connected' : ''}`} aria-hidden="true">
      <div className="orbit orbit-one" />
      <div className="orbit orbit-two" />
      <div className="art-node node-local">
        <Laptop size={23} />
        <span>localhost</span>
        <span className="node-dot" />
      </div>
      <div className="art-path">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="art-bridge">
        <Braces size={27} />
        <div className="bridge-check">
          {enabled ? <Check size={10} strokeWidth={3} /> : <Minus size={10} />}
        </div>
      </div>
      <div className="art-path second">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="art-node node-api">
        <Globe2 size={23} />
        <span>your API</span>
        <ArrowUpRight size={11} className="node-arrow" />
      </div>
      <div className="art-caption">
        {enabled ? 'A clear path for your requests.' : 'Good things happen when you connect.'}
      </div>
    </div>
  );
}
