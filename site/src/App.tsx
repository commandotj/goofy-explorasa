const App = () => {
    return (
        <div
            style={{
                fontFamily: "system-ui, sans-serif",
                maxWidth: 720,
                margin: "0 auto",
                padding: "4rem 1rem",
            }}
        >
            <h1>Goofy</h1>
            <p>
                A dual-pane file manager for fast, deliberate work with real files. Built with{" "}
                <strong>Tauri + React</strong>.
            </p>
            <h2>Features</h2>
            <ul>
                <li>Dual-pane file manager</li>
                <li>Breadcrumb navigation</li>
                <li>Native OS menus with i18n</li>
                <li>Drive/device quick-switch bar</li>
                <li>Dark mode</li>
            </ul>
            <h2>Download</h2>
            <p>
                Check the{" "}
                <a href="https://github.com/systembugtj/explorasa-react/releases">
                    Releases
                </a>{" "}
                page for the latest builds.
            </p>
        </div>
    );
};

export default App;
