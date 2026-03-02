import React from 'react';
import './EventCard.css';

const EventCard = ({ event, onClick }) => {
  const formatDate = (date) => {
    const now = new Date();
    const eventDate = new Date(date);
    const diffTime = eventDate - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) {
      return `逾期 ${Math.abs(diffDays)} 天`;
    } else if (diffDays === 0) {
      return '今天截止';
    } else if (diffDays === 1) {
      return '明天截止';
    } else {
      return `${diffDays} 天后截止`;
    }
  };

  const getUrgencyClass = (urgency) => {
    switch (urgency) {
      case 'overdue':
        return 'overdue';
      case 'urgent':
        return 'urgent';
      case 'warning':
        return 'warning';
      default:
        return 'normal';
    }
  };

  const getUrgencyText = (urgency) => {
    switch (urgency) {
      case 'overdue':
        return '已逾期';
      case 'urgent':
        return '紧急';
      case 'warning':
        return '即将到期';
      default:
        return '正常';
    }
  };

  return (
    <div className={`event-card ${getUrgencyClass(event.urgency)}`} onClick={() => onClick(event)}>
      <div className="event-card-header">
        <div className="event-info">
          <h3 className="event-title">{event.name}</h3>
          {!event._isDetailView && (
            <p className="case-info">{event.case_name} - {event.case_number}</p>
          )}
        </div>
        <div className="event-status">
          <span className={`urgency-badge ${getUrgencyClass(event.urgency)}`}>
            {getUrgencyText(event.urgency)}
          </span>
        </div>
      </div>
      
      <div className="event-details">
        {event.description && (
          <p className="event-description">{event.description}</p>
        )}
        
        <div className="event-meta">
          <div className="due-date">
            <span className="meta-label">截止时间:</span>
            <span className="meta-value">{event.due_date.toLocaleDateString()}</span>
          </div>
          <div className="time-remaining">
            <span className="meta-label">剩余:</span>
            <span className="meta-value">{formatDate(event.due_date)}</span>
          </div>
        </div>
        
        <div className="event-footer">
          {!event._isDetailView && (
            <>
              <div className="client-info">
                <span className="meta-label">委托人:</span>
                <span className="meta-value">{event.client_info || '未填写'}</span>
              </div>
              <div className="assigned-to">
                <span className="meta-label">负责人:</span>
                <span className="meta-value">{event.assigned_to}</span>
              </div>
            </>
          )}
          {event.is_hard_deadline && (
            <div className="hard-deadline-indicator">
              <span className="deadline-badge">硬性截止</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default EventCard;