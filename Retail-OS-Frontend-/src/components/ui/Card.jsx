import React from 'react';
import { Link } from 'react-router-dom';
import { BsCashStack, BsGraphUpArrow, BsPercent, BsTagFill } from 'react-icons/bs';
import '../../pages/Dashboard/dashboard.css';
import '../Categories/CategoryCards.css';
import '../Common/PageComponents.css';
import './ui.css';

export const PageContainer = ({ children, className = '', style = {}, ...props }) => (
    <div className={`dashboard-container ${className}`.trim()} style={style} {...props}>
        {children}
    </div>
);

export const PageTitle = ({ children, className = '', style = {}, ...props }) => (
    <h1 className={`dashboard-title ${className}`.trim()} style={style} {...props}>
        {children}
    </h1>
);

export const PageSubtitle = ({ children, className = '', style = {}, ...props }) => (
    <p className={`dashboard-subtitle ${className}`.trim()} style={style} {...props}>
        {children}
    </p>
);

/**
 * PageHeader — Shared header with optional icon badge, inline status pill, subtitle, and actions slot.
 */
export const PageHeader = ({
    title,
    subtitle,
    icon,
    badge,
    actions,
    actionBtn,
    children,
    className = '',
    style = {},
    ...props
}) => {
    const controls = actions || actionBtn;
    return (
        <header className={`dashboard-header ${className}`.trim()} style={style} {...props}>
            <div className="dashboard-title-wrap">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    {icon && (
                        <div
                            style={{
                                width: 40,
                                height: 40,
                                borderRadius: 10,
                                background: '#eef2ff',
                                color: '#6366f1',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 20,
                                flexShrink: 0,
                            }}
                        >
                            {icon}
                        </div>
                    )}
                    {typeof title === 'string' ? (
                        <h1 className="dashboard-title">{title}</h1>
                    ) : (
                        title
                    )}
                    {badge}
                </div>
                {subtitle && (
                    typeof subtitle === 'string' ? (
                        <p className="dashboard-subtitle">{subtitle}</p>
                    ) : (
                        subtitle
                    )
                )}
            </div>
            {controls && <div className="dashboard-controls page-header-actions">{controls}</div>}
            {children}
        </header>
    );
};

export const KpiGrid = ({
    children,
    columns,
    ariaLabel = 'Key Performance Indicators',
    className = '',
    style = {},
    ...props
}) => {
    const childCount = React.Children.count(children);
    const cols = columns || (childCount === 5 ? 5 : 4);
    const colClass = `kpi-grid-cols-${cols}`;

    return (
        <div
            className={`category-cards kpi-cards-grid ros-kpi-grid ${colClass} ${className}`.trim()}
            aria-label={ariaLabel}
            style={style}
            {...props}
        >
            {children}
        </div>
    );
};

export const KpiCard = ({
    title,
    label,
    value,
    subtitle,
    sub,
    subtitleIcon,
    subtitleColor,
    icon,
    variant = '',
    iconVariant = '',
    accentColor,
    valueColor,
    active = false,
    onClick,
    to,
    loading = false,
    tooltip,
    className = '',
    style = {},
    ...props
}) => {
    const cardTitle = title || label;
    const cardSub = subtitle || sub;
    const cardVariant = variant || '';
    const iconClass = iconVariant || variant || '';
    const cardTooltip = tooltip || (typeof cardTitle === 'string' ? cardTitle : undefined);

    let renderedIcon = icon;
    if (!renderedIcon) {
        if (cardVariant === 'revenue' || cardVariant === 'total-sales' || cardVariant === 'sales') {
            renderedIcon = <BsCashStack />;
        } else if (cardVariant === 'profit') {
            renderedIcon = <BsGraphUpArrow />;
        } else if (cardVariant === 'margin') {
            renderedIcon = <BsPercent />;
        } else if (cardVariant === 'cost' || cardVariant === 'lowstock') {
            renderedIcon = <BsTagFill />;
        }
    }

    const cardClasses = [
        'category-card',
        'kpi-category-card',
        'ros-kpi-card',
        cardVariant,
        active ? 'active-card' : '',
        className,
    ]
        .filter(Boolean)
        .join(' ');

    const cardStyle = {
        ...(accentColor ? { '--card-accent': accentColor } : {}),
        ...(onClick || to ? { cursor: 'pointer' } : {}),
        ...style,
    };

    const iconStyle = accentColor && !iconClass
        ? {
              backgroundColor: `${accentColor}18`,
              color: accentColor,
          }
        : undefined;

    const cardContent = (
        <div className="ros-kpi-card-inner">
            <div className="ros-kpi-card-body">
                {cardTitle && <h3 className="ros-kpi-card-title">{cardTitle}</h3>}
                {loading ? (
                    <div className="skeleton-box" style={{ width: 100, height: 26, margin: '4px 0' }} />
                ) : (
                    <h2 className="ros-kpi-card-value" style={valueColor ? { color: valueColor } : undefined}>{value}</h2>
                )}
                {cardSub && (
                    <span
                        className="kpi-subtitle"
                        style={{
                            fontSize: 11.5,
                            fontWeight: 500,
                            marginTop: 4,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            maxWidth: '100%',
                            ...(subtitleColor ? { color: subtitleColor } : {}),
                        }}
                    >
                        {subtitleIcon}
                        {cardSub}
                    </span>
                )}
            </div>
            {renderedIcon && (
                <div className={`kpi-icon-wrap ros-kpi-icon ${iconClass}`.trim()} style={iconStyle}>
                    {renderedIcon}
                </div>
            )}
        </div>
    );

    if (to) {
        return (
            <Link
                to={to}
                className={cardClasses}
                title={cardTooltip}
                style={{ textDecoration: 'none', color: 'inherit', ...cardStyle }}
                {...props}
            >
                {cardContent}
            </Link>
        );
    }

    if (onClick) {
        return (
            <div
                className={cardClasses}
                title={cardTooltip}
                onClick={onClick}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onClick(e);
                    }
                }}
                style={cardStyle}
                {...props}
            >
                {cardContent}
            </div>
        );
    }

    return (
        <div className={cardClasses} title={cardTooltip} style={cardStyle} {...props}>
            {cardContent}
        </div>
    );
};

export const StatCard = KpiCard;

export const SectionCard = ({
    title,
    subtitle,
    icon,
    iconVariant = 'blue',
    headerActions,
    children,
    className = '',
    bodyClassName = '',
    style = {},
    ...props
}) => (
    <section className={`dashboard-card ${className}`.trim()} style={style} {...props}>
        {(title || subtitle || icon || headerActions) && (
            <div className="dashboard-card-header">
                <div className="card-title-group">
                    {icon && <div className={`card-header-icon ${iconVariant}`.trim()}>{icon}</div>}
                    <div>
                        {title && <h3 className="card-title">{title}</h3>}
                        {subtitle && <p className="card-subtitle">{subtitle}</p>}
                    </div>
                </div>
                {headerActions && <div className="section-card-actions">{headerActions}</div>}
            </div>
        )}
        <div className={`dashboard-card-body-wrap ${bodyClassName}`.trim()}>{children}</div>
    </section>
);

export const SummaryStrip = ({ children, className = '', ariaLabel = 'Summary Metrics', style = {}, ...props }) => (
    <section className={`ros-summary-strip ${className}`.trim()} aria-label={ariaLabel} style={style} {...props}>
        {children}
    </section>
);

export const SummaryStripItem = ({ label, value, valueColor, subtitle, className = '', style = {}, ...props }) => (
    <div className={`ros-summary-item ${className}`.trim()} style={style} {...props}>
        <div className="ros-summary-label">{label}</div>
        <div className="ros-summary-val" style={valueColor ? { color: valueColor } : undefined}>{value}</div>
        {subtitle && <div className="ros-summary-sub">{subtitle}</div>}
    </div>
);
