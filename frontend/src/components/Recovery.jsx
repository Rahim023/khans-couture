import React from "react";

export default class Recovery extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" style={{ background: "#fbf8f1", color: "#501827", padding: "12vh 6vw", textAlign: "center" }}>
        <p style={{ letterSpacing: "0.2em", fontSize: 13 }}>KHAN’S COUTURE</p>
        <h1 style={{ font: "2.25rem Georgia, serif", margin: "1rem 0" }}>
          This page couldn’t load
        </h1>
        <p>Check your connection and reload the page.</p>
        <button type="button" onClick={() => window.location.reload()}
          style={{ background: "#501827", color: "white", padding: "12px 24px", borderRadius: 6, margin: 20 }}>
          Reload page
        </button>
        <a href="/" style={{textDecoration:"underline"}}>Go home</a>
      </main>
    );
  }
}
