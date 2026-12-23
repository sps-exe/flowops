import { Component } from 'react';
import { store } from '../services/store.js';
import { explain } from '../utils/errors.js';
import { translator } from '../utils/text.js';

const leave = () => {
  store.remove('oneflow_open');
  window.location.replace('/');
};

export default function Problem({ error, title = 'problem.title', t = translator(store.get('flowops_lang') || 'en') }) {
  return (
    <main className="problem">
      <div className="sheet-paper" role="alert">
        <h1>{t(title)}</h1>
        <p>{explain(error, t)}</p>
        <p>{t('problem.safe')}</p>
        <button type="button" className="button" onClick={() => window.location.reload()}>{t('problem.again')}</button>
        <button type="button" className="button button-quiet" onClick={leave}>{t('problem.back')}</button>
      </div>
    </main>
  );
}

// A broken page shows what happened and a way out, never an empty screen.
export class Guard extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    return this.state.error ? <Problem error={this.state.error} /> : this.props.children;
  }
}
