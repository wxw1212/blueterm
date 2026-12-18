import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function GroupModal() {
  const { groupModal, closeGroupModal, saveGroup } = useAppStore();
  const [name, setName] = useState('');

  useEffect(() => {
    if (groupModal.open) {
      setName(groupModal.editing?.name || '');
    }
  }, [groupModal]);

  if (!groupModal.open) return null;

  const handleSave = async () => {
    if (!name.trim()) return;
    await saveGroup({
      id: groupModal.editing?.id || '',
      name: name.trim(),
      parent_id: groupModal.editing?.parent_id ?? null,
      sort_order: groupModal.editing?.sort_order ?? 0,
    });
    closeGroupModal();
  };

  return (
    <div className="modal-backdrop" onClick={closeGroupModal}>
      <div className="modal-card" style={{ width: 380 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>{groupModal.editing ? '重命名分组' : '新建分组'}</span>
          <button className="tab-close" onClick={closeGroupModal}>
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">
          <div className="form-field">
            <label className="form-label">分组名称</label>
            <input
              className="input"
              autoFocus
              placeholder="例如：阿克苏 / 生产环境"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
            />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={closeGroupModal}>
            取消
          </button>
          <button className="btn btn-primary" onClick={handleSave}>
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
