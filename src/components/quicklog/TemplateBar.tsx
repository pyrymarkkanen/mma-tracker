import React from 'react';
import { Copy } from 'lucide-react';
import { TrainingTemplate } from '../../types/training';

interface TemplateBarProps {
  templates: TrainingTemplate[];
  hasSessions: boolean;
  onApplyTemplate: (tpl: TrainingTemplate) => void;
  onDeleteTemplate: (id: string) => void;
  onCopyPrevious: () => void;
}

export const TemplateBar: React.FC<TemplateBarProps> = React.memo(({
  templates,
  hasSessions,
  onApplyTemplate,
  onDeleteTemplate,
  onCopyPrevious,
}) => {
  if (templates.length === 0 && !hasSessions) {
    return null;
  }

  return (
    <div className="template-bar-strip">
      <div className={`section-head ${templates.length === 0 ? 'section-head-flush' : ''}`}>
        <span className="field-label field-label-inline">Treenipohjat</span>
        {hasSessions && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onCopyPrevious}
          >
            <Copy size={13} />
            Kopioi edellinen
          </button>
        )}
      </div>

      {templates.length > 0 && (
        <div className="pill-group">
          {templates.map((tpl) => (
            <div key={tpl.id} className="template-pill">
              <button
                type="button"
                className="template-pill-apply"
                onClick={() => onApplyTemplate(tpl)}
              >
                {tpl.name}
              </button>
              <button
                type="button"
                className="template-pill-remove"
                aria-label={`Poista pohja ${tpl.name}`}
                onClick={() => onDeleteTemplate(tpl.id)}
              >
                &times;
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
TemplateBar.displayName = 'TemplateBar';
