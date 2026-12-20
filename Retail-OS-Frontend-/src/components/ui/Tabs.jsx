import React from 'react';
import './ui.css';

/**
 * TabGroup — Shared segmented pill tab switcher across Admin and Manager modules.
 */
const TabGroup = ({
    tabs = [], // [{ id, label, icon?, badge?, hidden? }]
    activeTab,
    onChange,
    className = '',
    style = {},
}) => {
    const visibleTabs = tabs.filter((t) => t && !t.hidden);
    if (visibleTabs.length === 0) return null;

    return (
        <div className={`ros-tabs ${className}`.trim()} style={style} role="tablist">
            {visibleTabs.map((tab) => {
                const isActive = tab.id === activeTab;
                return (
                    <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => onChange && onChange(tab.id)}
                        className={`ros-tab-btn${isActive ? ' ros-tab-btn--active' : ''}`}
                    >
                        {tab.icon}
                        <span>{tab.label}</span>
                        {tab.badge !== undefined && tab.badge !== null && (
                            <span style={{ opacity: isActive ? 0.95 : 0.75 }}>({tab.badge})</span>
                        )}
                    </button>
                );
            })}
        </div>
    );
};

export default TabGroup;
