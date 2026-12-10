import LearningFramework from './LearningFramework'

function App() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Capgemini home">
          <img src={`${import.meta.env.BASE_URL}capgemini-white.svg`} alt="Capgemini" />
        </a>
        <div className="topbar-right">
          <span className="creator-credit">Created by Rick Saha</span>
          <div className="topbar-context">
            <span className="topbar-context-mark" />
            Learning &amp; Development
          </div>
          <section className="spoc-directory" aria-label="SPOC contacts">
            <dl className="spoc-list">
              <div className="spoc-item">
                <dt>Architect SPOC</dt>
                <dd>Rick Saha</dd>
              </div>
              <div className="spoc-item">
                <dt>Industry SPOC</dt>
                <dd>Rick Saha</dd>
              </div>
              <div className="spoc-item">
                <dt>BA SPOC</dt>
                <dd>Rick Saha</dd>
              </div>
              <div className="spoc-item">
                <dt>Cloud SPOC</dt>
                <dd>Poonam Parihari</dd>
              </div>
              <div className="spoc-item">
                <dt>AI &amp; Claude SPOC</dt>
                <dd>Javed Rehman</dd>
              </div>
              <div className="spoc-item">
                <dt>Ocean SPOC</dt>
                <dd>Rafa</dd>
              </div>
              <div className="spoc-item">
                <dt>EM SPOCs</dt>
                <dd>Alberto Huerta</dd>
                <dd>Jatin Shah</dd>
              </div>
              <div className="spoc-item">
                <dt>Agile SPOC</dt>
                <dd>To be Decided</dd>
              </div>
            </dl>
          </section>
        </div>
      </header>

      <main className="main-content">
        <LearningFramework />
      </main>

      <footer className="footer">
        <span>Capgemini Learning Framework</span>
        <span>Shared aggregate counts · Individual records stored in this browser</span>
      </footer>
    </div>
  )
}

export default App
