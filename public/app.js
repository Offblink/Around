"use strict";
(function () {
    'use strict';
    const API_BASE = ''; // 联调改IP
    let socket = null;
    let currentUser = null;
    let selectedUserId = null;
    let contacts = [];
    let messagesMap = new Map();
    let quotingMessage = null;
    let tempMessageMap = new Map();
    const el = {
        registerModal: document.getElementById('registerModal'),
        chatContainer: document.getElementById('chatContainer'),
        nicknameInput: document.getElementById('nicknameInput'),
        errorTip: document.getElementById('errorTip'),
        confirmBtn: document.getElementById('confirmBtn'),
        settingsModal: document.getElementById('settingsModal'),
        nicknameSettingInput: document.getElementById('nicknameSettingInput'),
        settingErrorTip: document.getElementById('settingErrorTip'),
        saveSettingsBtn: document.getElementById('saveSettingsBtn'),
        contactList: document.getElementById('contactList'),
        emptyChatView: document.getElementById('emptyChatView'),
        chatPanel: document.getElementById('chatPanel'),
        currentPeerName: document.getElementById('currentPeerName'),
        messagesBox: document.getElementById('messagesBox'),
        msgTextarea: document.getElementById('msgTextarea'),
        sendBtn: document.getElementById('sendBtn'),
        quoteCard: document.getElementById('quoteCard'),
        quoteText: document.getElementById('quoteText'),
        cancelQuote: document.getElementById('cancelQuote'),
        settingsContent: document.getElementById('settingsContent')
    };
    // 🔥 新增：文件相关DOM元素
    const fileElements = {
        fileInput: document.createElement('input'),
        fileUploadBtn: null,
        fileUploadModal: null,
        fileListContainer: null,
        fileSummary: null,
        totalSize: null,
        totalCount: null,
        fileCountBadge: null,
        uploadProgress: null,
        cancelUploadBtn: null,
        sendFileBtn: null,
        progressFill: null,
        progressText: null,
        currentFile: null
    };
    let uploadingFiles = []; // 🔥 修改：支持多个文件
    // 🚀 启动
    async function init() {
        const savedId = localStorage.getItem('user_id');
        if (savedId) {
            try {
                const res = await fetch(`${API_BASE}/api/user/${savedId}`);
                if (res.ok) {
                    currentUser = await res.json();
                    showMainUI();
                    connectWebSocket();
                    initFileUpload(); // 🔥 新增：初始化文件上传
                }
                else {
                    throw new Error('ID失效');
                }
            }
            catch (_a) {
                localStorage.removeItem('user_id');
                alert('用户档案已重置，请重新注册');
            }
        }
        bindEvents();
    }
    // 🔥 新增：初始化文件上传功能
    function initFileUpload() {
        // 创建文件选择输入框
        fileElements.fileInput.type = 'file';
        fileElements.fileInput.accept = '*/*';
        fileElements.fileInput.multiple = true; // 🔥 新增：允许多选
        fileElements.fileInput.style.display = 'none';
        document.body.appendChild(fileElements.fileInput);
        // 添加上传按钮到聊天界面
        const chatFooter = document.querySelector('.send-box'); // ✅ 修复：使用正确的选择器
        if (chatFooter) {
            const uploadBtn = document.createElement('button');
            uploadBtn.innerHTML = '📎';
            uploadBtn.className = 'file-upload-btn';
            uploadBtn.title = '发送文件（支持拖放）';
            uploadBtn.addEventListener('click', () => fileElements.fileInput.click());
            chatFooter.insertBefore(uploadBtn, el.msgTextarea);
            fileElements.fileUploadBtn = uploadBtn;
        }
        // 🔥 新增：初始化拖放上传
        initDragAndDrop();
        // 创建上传模态框
        createFileUploadModal();
        // 监听文件选择
        fileElements.fileInput.addEventListener('change', handleFileSelect);
    }
    // 🔥 新增：初始化拖放上传
    function initDragAndDrop() {
        const chatArea = (document.querySelector('.chat-panel') || document.body);
        // 防止默认拖放行为
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            chatArea.addEventListener(eventName, preventDefaults, false);
        });
        function preventDefaults(e) {
            e.preventDefault();
            e.stopPropagation();
        }
        // 添加拖放高亮效果
        ['dragenter', 'dragover'].forEach(eventName => {
            chatArea.addEventListener(eventName, highlight, false);
        });
        ['dragleave', 'drop'].forEach(eventName => {
            chatArea.addEventListener(eventName, unhighlight, false);
        });
        function highlight(e) {
            chatArea.classList.add('drag-highlight');
        }
        function unhighlight(e) {
            chatArea.classList.remove('drag-highlight');
        }
        // 处理文件拖放
        chatArea.addEventListener('drop', handleDrop, false);
        function handleDrop(e) {
            const dt = e.dataTransfer;
            const files = dt ? dt.files : null;
            if (files && files.length > 0) {
                // 🔥 新增：处理拖放文件
                handleDroppedFiles(files);
            }
        }
    }
    // 🔥 新增：处理拖放的文件
    function handleDroppedFiles(files) {
        if (!selectedUserId || !currentUser) {
            alert('请先选择聊天对象');
            return;
        }
        // 将FileList转换为数组
        const filesArray = Array.from(files);
        if (filesArray.length === 0)
            return;
        // 单文件：直接上传
        if (filesArray.length === 1) {
            uploadingFiles = [filesArray[0]];
            showFileUploadModal();
        }
        // 多文件：批量处理
        else {
            uploadingFiles = filesArray;
            showBatchUploadModal();
        }
    }
    // 🔥 新增：创建文件上传模态框（支持批量）
    function createFileUploadModal() {
        const modal = document.createElement('div');
        modal.className = 'modal hidden';
        modal.id = 'fileUploadModal';
        modal.innerHTML = `
      <div class="modal-content" style="max-width: 600px; max-height: 80vh;">
        <div class="modal-header">
          <h3>发送文件 <span id="fileCountBadge" style="font-size: 14px; background: #007bff; color: white; padding: 2px 8px; border-radius: 10px; margin-left: 8px;"></span></h3>
        </div>
        <div class="modal-body" style="display: flex; flex-direction: column; height: 100%;">
          <div class="file-list-container" id="fileListContainer" style="flex: 1; overflow-y: auto; max-height: 300px; margin-bottom: 20px;">
            <!-- 文件列表将动态插入到这里 -->
          </div>
          <div class="file-summary" id="fileSummary" style="margin-bottom: 20px; padding: 12px; background: #f8f9fa; border-radius: 8px;">
            <div style="display: flex; justify-content: space-between;">
              <span>总大小: <span id="totalSize">0 KB</span></span>
              <span>文件数: <span id="totalCount">0</span></span>
            </div>
          </div>
          <div class="upload-progress" id="uploadProgress" style="display: none;">
            <div class="progress-bar">
              <div class="progress-fill" id="progressFill"></div>
            </div>
            <div class="progress-text" id="progressText">准备上传...</div>
            <div class="current-file" id="currentFile" style="font-size: 12px; color: #666; margin-top: 4px;"></div>
          </div>
          <div class="modal-actions">
            <button class="btn btn-secondary" id="cancelUploadBtn">取消</button>
            <button class="btn btn-primary" id="sendFileBtn" disabled>发送文件</button>
          </div>
        </div>
      </div>
    `;
        document.body.appendChild(modal);
        // 获取元素引用
        fileElements.fileUploadModal = modal;
        fileElements.fileListContainer = modal.querySelector('#fileListContainer');
        fileElements.fileSummary = modal.querySelector('#fileSummary');
        fileElements.totalSize = modal.querySelector('#totalSize');
        fileElements.totalCount = modal.querySelector('#totalCount');
        fileElements.fileCountBadge = modal.querySelector('#fileCountBadge');
        fileElements.uploadProgress = modal.querySelector('#uploadProgress');
        fileElements.cancelUploadBtn = modal.querySelector('#cancelUploadBtn');
        fileElements.sendFileBtn = modal.querySelector('#sendFileBtn');
        fileElements.progressFill = modal.querySelector('#progressFill');
        fileElements.progressText = modal.querySelector('#progressText');
        fileElements.currentFile = modal.querySelector('#currentFile');
        // 绑定事件
        fileElements.cancelUploadBtn.addEventListener('click', () => {
            modal.classList.add('hidden');
            resetFileUpload();
        });
        fileElements.sendFileBtn.addEventListener('click', uploadFilesSequentially); // 🔥 修改为顺序上传
    }
    // 🔥 修改：处理文件选择（支持多文件）
    function handleFileSelect(e) {
        const files = e.target.files;
        if (!files || files.length === 0)
            return;
        if (!selectedUserId || !currentUser) {
            alert('请先选择聊天对象');
            return;
        }
        const filesArray = Array.from(files);
        uploadingFiles = filesArray;
        if (filesArray.length === 1) {
            showFileUploadModal();
        }
        else {
            showBatchUploadModal();
        }
    }
    // 🔥 新增：显示批量上传模态框
    function showBatchUploadModal() {
        if (!uploadingFiles || uploadingFiles.length === 0)
            return;
        // 更新文件计数
        fileElements.fileCountBadge.textContent = uploadingFiles.length + '个文件';
        fileElements.totalCount.textContent = String(uploadingFiles.length);
        // 计算总大小
        const totalBytes = uploadingFiles.reduce((sum, file) => sum + file.size, 0);
        fileElements.totalSize.textContent = formatFileSize(totalBytes);
        // 清空并重新填充文件列表
        fileElements.fileListContainer.innerHTML = '';
        uploadingFiles.forEach((file, index) => {
            const fileItem = document.createElement('div');
            fileItem.className = 'file-item';
            fileItem.style.cssText = `
        display: flex;
        align-items: center;
        padding: 12px;
        border-bottom: 1px solid #eee;
        background: white;
      `;
            const icon = getFileIcon(file.type, file.name);
            fileItem.innerHTML = `
	  <div style="font-size: 24px; margin-right: 12px;">${icon}</div>
	  <div style="flex: 1; min-width: 0;">
		<div style="font-weight: 500; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
		  ${escapeHtml(file.name)}
		</div>
		<div style="font-size: 12px; color: #666;">
		  ${formatFileSize(file.size)} • ${file.type || '未知类型'}
		</div>
	  </div>
	  <button class="remove-file-btn" data-index="${index}" style="
		background: #dc3545;
		color: white;
		border: none;
		width: 15px;
		height: 24px;
		border-radius: 50%;
		cursor: pointer;
		font-size: 12px;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
	  ">×</button>
	`;
            fileElements.fileListContainer.appendChild(fileItem);
        });
        // 添加删除按钮事件
        fileElements.fileListContainer.querySelectorAll('.remove-file-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const index = parseInt(e.target.dataset.index || '0');
                removeFileFromList(index);
            });
        });
        // 启用发送按钮
        fileElements.sendFileBtn.disabled = false;
        // 显示模态框
        fileElements.fileUploadModal.classList.remove('hidden');
    }
    // 🔥 新增：显示单文件上传模态框
    function showFileUploadModal() {
        if (!uploadingFiles || uploadingFiles.length !== 1)
            return;
        const file = uploadingFiles[0];
        // 更新文件计数
        fileElements.fileCountBadge.textContent = '1个文件';
        fileElements.totalCount.textContent = '1';
        fileElements.totalSize.textContent = formatFileSize(file.size);
        // 显示单文件预览
        fileElements.fileListContainer.innerHTML = `
      <div class="single-file-preview" style="text-align: center; padding: 20px;">
        <div style="font-size: 48px; margin-bottom: 16px;">${getFileIcon(file.type, file.name)}</div>
        <div style="font-weight: 500; font-size: 16px; margin-bottom: 8px; word-break: break-all;">
          ${escapeHtml(file.name)}
        </div>
        <div style="font-size: 14px; color: #666;">
          ${formatFileSize(file.size)} • ${file.type || '未知类型'}
        </div>
      </div>
    `;
        // 启用发送按钮
        fileElements.sendFileBtn.disabled = false;
        // 显示模态框
        fileElements.fileUploadModal.classList.remove('hidden');
    }
    // 🔥 新增：从文件列表中移除文件
    function removeFileFromList(index) {
        if (uploadingFiles && uploadingFiles.length > index) {
            uploadingFiles.splice(index, 1);
            if (uploadingFiles.length === 0) {
                fileElements.fileUploadModal.classList.add('hidden');
                resetFileUpload();
            }
            else if (uploadingFiles.length === 1) {
                showFileUploadModal();
            }
            else {
                showBatchUploadModal();
            }
        }
    }
    // 🔥 修改：上传文件（支持批量顺序上传）
    async function uploadFilesSequentially() {
        if (!uploadingFiles || uploadingFiles.length === 0 || !selectedUserId || !currentUser) {
            alert('请先选择和聊天对象');
            return;
        }
        // 禁用按钮，显示进度
        fileElements.sendFileBtn.disabled = true;
        fileElements.cancelUploadBtn.disabled = true;
        fileElements.uploadProgress.style.display = 'block';
        let successfulUploads = 0;
        let failedUploads = 0;
        // 顺序上传每个文件
        for (let i = 0; i < uploadingFiles.length; i++) {
            const file = uploadingFiles[i];
            // 更新当前文件信息
            fileElements.currentFile.textContent = `正在上传: ${file.name} (${i + 1}/${uploadingFiles.length})`;
            fileElements.progressText.textContent = `准备上传 ${i + 1}/${uploadingFiles.length}`;
            try {
                const result = await uploadSingleFile(file, i, uploadingFiles.length);
                if (result.success) {
                    successfulUploads++;
                }
                else {
                    failedUploads++;
                }
            }
            catch (error) {
                console.error(`文件上传失败 ${file.name}:`, error);
                failedUploads++;
            }
            // 更新总进度
            const overallProgress = Math.round(((i + 1) / uploadingFiles.length) * 100);
            fileElements.progressFill.style.width = overallProgress + '%';
            fileElements.progressText.textContent = `${overallProgress}% (${i + 1}/${uploadingFiles.length})`;
        }
        // 完成上传
        setTimeout(() => {
            fileElements.fileUploadModal.classList.add('hidden');
            resetFileUpload();
            cancelQuoting();
            // 显示上传结果
            if (failedUploads === 0) {
                alert(`✅ 已成功发送 ${successfulUploads} 个文件`);
            }
            else {
                alert(`📊 上传完成: ${successfulUploads} 成功, ${failedUploads} 失败`);
            }
        }, 1000);
    }
    // 🔥 新增：上传单个文件
    function uploadSingleFile(file, index, total) {
        return new Promise((resolve, reject) => {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('userId', currentUser.id);
            formData.append('toId', selectedUserId);
            if (quotingMessage) {
                formData.append('quoteId', quotingMessage.id);
            }
            const tempId = 'file_tmp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9) + '_' + index;
            formData.append('tempId', tempId);
            const xhr = new XMLHttpRequest();
            // 监听上传进度
            xhr.upload.addEventListener('progress', (e) => {
                if (e.lengthComputable) {
                    const fileProgress = Math.round((e.loaded / e.total) * 100);
                    const overallProgress = Math.round(((index + (e.loaded / e.total)) / total) * 100);
                    fileElements.progressFill.style.width = overallProgress + '%';
                    fileElements.progressText.textContent = `${fileProgress}% (文件 ${index + 1}/${total})`;
                }
            });
            // 处理响应
            xhr.addEventListener('load', () => {
                if (xhr.status === 200) {
                    const response = JSON.parse(xhr.responseText);
                    // 创建临时文件消息
                    const tempMsg = {
                        id: tempId,
                        fromId: currentUser.id,
                        toId: selectedUserId,
                        fromSelf: true,
                        content: '',
                        timestamp: Date.now(),
                        quoteId: quotingMessage === null || quotingMessage === void 0 ? void 0 : quotingMessage.id,
                        type: 'file',
                        fileName: file.name,
                        fileSize: file.size,
                        mimeType: file.type
                    };
                    // 添加到消息列表
                    if (!messagesMap.has(selectedUserId))
                        messagesMap.set(selectedUserId, []);
                    messagesMap.get(selectedUserId).push(tempMsg);
                    tempMessageMap.set(tempId, tempMsg);
                    // 重新渲染
                    renderMessages();
                    resolve({ success: true, file: file.name });
                }
                else {
                    let errorMsg = '上传失败';
                    try {
                        const error = JSON.parse(xhr.responseText);
                        errorMsg = error.error || errorMsg;
                    }
                    catch (_a) { }
                    console.error(`上传失败 ${file.name}:`, errorMsg);
                    resolve({ success: false, file: file.name, error: errorMsg });
                }
            });
            // 处理错误
            xhr.addEventListener('error', () => {
                console.error(`网络错误 ${file.name}`);
                resolve({ success: false, file: file.name, error: '网络错误' });
            });
            // 发送请求
            xhr.open('POST', `${API_BASE}/api/upload`);
            xhr.send(formData);
        });
    }
    // 🔥 修改：重置文件上传状态
    function resetFileUpload() {
        uploadingFiles = [];
        fileElements.fileInput.value = '';
        fileElements.sendFileBtn.disabled = true;
        fileElements.cancelUploadBtn.disabled = false;
        fileElements.uploadProgress.style.display = 'none';
        fileElements.progressFill.style.width = '0%';
        fileElements.progressText.textContent = '0%';
        fileElements.currentFile.textContent = '';
        fileElements.fileCountBadge.textContent = '';
        fileElements.totalCount.textContent = '0';
        fileElements.totalSize.textContent = '0 KB';
        fileElements.fileListContainer.innerHTML = '';
    }
    // 🔥 新增：获取文件图标
    function getFileIcon(mimeType, fileName) {
        const extension = fileName.split('.').pop().toLowerCase();
        // 图片类型
        if (mimeType && mimeType.startsWith('image/')) {
            return '🖼️';
        }
        // 文档类型
        if (mimeType && mimeType.includes('pdf'))
            return '📄';
        if (mimeType && (mimeType.includes('word') || mimeType.includes('doc')))
            return '📝';
        if (mimeType && (mimeType.includes('excel') || mimeType.includes('sheet')))
            return '📊';
        if (mimeType && (mimeType.includes('powerpoint') || mimeType.includes('presentation')))
            return '📽️';
        if (mimeType && mimeType.includes('text'))
            return '📄';
        // 通过扩展名判断
        if (/docx?/.test(extension))
            return '📝';
        if (/xlsx?/.test(extension))
            return '📊';
        if (/pptx?/.test(extension))
            return '📽️';
        if (/(txt|md|json|xml|yaml|yml)/.test(extension))
            return '📄';
        // 压缩文件
        if (/(zip|rar|7z|tar|gz)/.test(extension))
            return '🗜️';
        // 视频文件
        if ((mimeType && mimeType.startsWith('video/')) || /(mp4|avi|mov|wmv|flv)/.test(extension))
            return '🎬';
        // 音频文件
        if ((mimeType && mimeType.startsWith('audio/')) || /(mp3|wav|flac|ogg)/.test(extension))
            return '🎵';
        // 默认
        return '📎';
    }
    // 🔥 新增：格式化文件大小
    function formatFileSize(bytes) {
        if (bytes === 0)
            return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }
    // 🔗 WebSocket
    function connectWebSocket() {
        if (!(currentUser === null || currentUser === void 0 ? void 0 : currentUser.id))
            return;
        const uid = currentUser.id;
        const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        socket = new WebSocket(`${proto}//${location.host}`);
        socket.addEventListener('open', () => {
            socket.send(JSON.stringify({ type: 'SET_USER_ID', payload: { id: uid } }));
            loadContacts();
        });
        socket.addEventListener('message', e => {
            try {
                handleWSMessage(JSON.parse(e.data));
            }
            catch (_a) { }
        });
        socket.addEventListener('close', () => console.warn('连接断开'));
    }
    function handleWSMessage(data) {
        switch (data.type) {
            case 'USER_JOINED':
                addOrUpdateContact(data.payload);
                break;
            case 'USER_LEFT':
                removeContact(data.payload.id);
                break;
            case 'NEW_MESSAGE':
                appendMessage(data.payload, false);
                break;
            case 'HISTORY_MESSAGE':
                appendMessage(data.payload, true);
                break;
            case 'PROFILE_UPDATED':
                updateProfileLocally(data.payload);
                break;
            case 'MESSAGE_RECALLED':
                updateRecalledMessage(data.payload);
                break;
            case 'MESSAGE_CONFIRMED':
                handleMessageConfirmed(data.payload);
                break;
        }
    }
    // 📨 消息处理
    function appendMessage(payload, isHistory) {
        const { id, fromId, content, timestamp, quoteId, type, fileName, fileSize, mimeType } = payload;
        const isSelf = fromId === currentUser.id;
        const targetId = isSelf ? payload.toId : fromId;
        if (!messagesMap.has(targetId))
            messagesMap.set(targetId, []);
        const list = messagesMap.get(targetId);
        // ✅ 处理撤回状态
        if (type === 'recalled') {
            const existing = list.find(m => m.id === id);
            if (existing) {
                existing.type = 'recalled';
                existing.content = '该消息已被撤回';
                existing.quoteId = undefined;
            }
            renderMessages();
            return;
        }
        // 🔥 修复关键：处理消息确认（仅针对临时消息）
        if (!isHistory && isSelf) {
            const tempMsgIndex = list.findIndex(m => (m.id.startsWith('tmp_') || m.id.startsWith('file_tmp_')) &&
                Math.abs(m.timestamp - timestamp) < 5000);
            if (tempMsgIndex > -1) {
                // 找到临时消息，用服务端返回的正规ID替换它
                list[tempMsgIndex].id = id;
                // 更新其他字段
                const p = payload;
                const m = list[tempMsgIndex];
                Object.keys(p).forEach(key => {
                    if (p[key] !== undefined) {
                        m[key] = p[key];
                    }
                });
                // 如果此时正在与该联系人的聊天窗口中，立即重新渲染以更新DOM
                if (selectedUserId === targetId) {
                    renderMessages();
                }
                return;
            }
        }
        // 新消息入库
        list.push({
            id,
            fromId,
            fromSelf: isSelf,
            content,
            timestamp,
            quoteId,
            type: type || 'text',
            fileName,
            fileSize,
            mimeType
        });
        if (!isHistory)
            renderMessages();
        if (fromId !== selectedUserId && !isSelf)
            setUnreadBadge(fromId, true);
    }
    function handleMessageConfirmed(payload) {
        const { tempId, realId, fromId, toId } = payload;
        const targetId = fromId === currentUser.id ? toId : fromId;
        const list = messagesMap.get(targetId);
        if (!list)
            return;
        const tempMsgIndex = list.findIndex(m => m.id === tempId);
        if (tempMsgIndex > -1) {
            list[tempMsgIndex].id = realId;
            tempMessageMap.delete(tempId);
            if (selectedUserId === targetId) {
                renderMessages();
            }
        }
    }
    function updateRecalledMessage(payload) {
        const { messageId, targetId } = payload;
        const list = messagesMap.get(targetId === currentUser.id ? selectedUserId : targetId);
        const msg = list === null || list === void 0 ? void 0 : list.find(m => m.id === messageId);
        if (msg) {
            msg.type = 'recalled';
            msg.content = '该消息已被撤回';
            msg.quoteId = undefined;
            renderMessages();
        }
    }
    // ✍️ 事件绑定
    function bindEvents() {
        el.confirmBtn.addEventListener('click', doRegister);
        el.saveSettingsBtn.addEventListener('click', updateProfile);
        el.cancelQuote.addEventListener('click', cancelQuoting);
        el.msgTextarea.addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        });
        el.sendBtn.addEventListener('click', sendMessage);
        el.settingsModal.addEventListener('click', e => {
            if (e.target === el.settingsModal) {
                el.settingsModal.classList.add('hidden');
            }
        });
        el.settingsContent.addEventListener('click', e => e.stopPropagation());
    }
    // 📝 注册
    async function doRegister() {
        const nickname = el.nicknameInput.value.trim();
        if (nickname.length < 2 || nickname.length > 12) {
            el.errorTip.textContent = '2~12字符';
            return;
        }
        try {
            const res = await fetch(`${API_BASE}/api/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nickname })
            });
            const result = await res.json();
            if (result.success) {
                currentUser = result.user;
                localStorage.setItem('user_id', currentUser.id);
                el.registerModal.classList.add('hidden');
                el.chatContainer.classList.remove('hidden');
                connectWebSocket();
                initFileUpload(); // 🔥 新增：注册后初始化文件上传
            }
            else {
                el.errorTip.textContent = result.error || '注册失败';
            }
        }
        catch (_a) {
            el.errorTip.textContent = '服务端未响应';
        }
    }
    // ⚙️ 设置页
    async function updateProfile() {
        const newNick = el.nicknameSettingInput.value.trim();
        if (!newNick || newNick === currentUser.nickname) {
            el.settingsModal.classList.add('hidden');
            return;
        }
        try {
            const res = await fetch(`${API_BASE}/api/users/${currentUser.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nickname: newNick })
            });
            const result = await res.json();
            if (result.success) {
                location.reload();
            }
            else {
                el.settingErrorTip.textContent = result.error || '更新失败';
            }
        }
        catch (_a) {
            el.settingErrorTip.textContent = '更新失败';
        }
    }
    // 🎨 渲染联系人
    async function loadContacts() {
        try {
            const res = await fetch(`${API_BASE}/api/users`);
            contacts = await res.json();
            renderContactList();
        }
        catch (_a) { }
    }
    function renderContactList() {
        el.contactList.innerHTML = contacts.filter(u => u.id !== currentUser.id).map(user => `
      <li class="contact-item" data-id="${user.id}">
        <div class="user-avatar">${user.nickname[0].toUpperCase()}</div>
        <div class="contact-info">
          <div class="nickname">${escapeHtml(user.nickname)}</div>
          <div class="status">${user.online ? '在线' : '离线'} · ${(user.ip || '').replace('::ffff:', '')}</div>
        </div>
        <div class="unread-badge" data-unread="${user.id}"></div>
      </li>
    `).join('');
        document.querySelectorAll('.contact-item').forEach(item => {
            item.addEventListener('click', () => selectConversation(item.dataset.id || ''));
        });
    }
    // 💬 聊天渲染
    function renderMessages() {
        if (!selectedUserId)
            return;
        const peerId = selectedUserId;
        const msgs = messagesMap.get(peerId) || [];
        el.messagesBox.innerHTML = msgs.map(msg => {
            const isRecalled = msg.type === 'recalled';
            // ✅ 撤回消息不显示引用条
            const quoteContent = !isRecalled && msg.quoteId ?
                `<div class="message-quote">${getQuoteText(msg.quoteId, msgs)}</div>` : '';
            // 🔥 修复1：分离引用和撤回的显示条件
            const canReply = !isRecalled;
            const canRecall = msg.fromSelf && !isRecalled && msg.timestamp > Date.now() - 180000;
            const replyBtn = canReply ?
                `<button class="action-btn reply" title="引用" onclick="window.replyMessage('${msg.id}')">↩️</button>` : '';
            const recallBtn = canRecall ?
                `<button class="action-btn recall" title="撤回" onclick="window.recallMessage('${msg.id}')">🗑️</button>` : '';
            const actions = (canReply || canRecall) ? `
        <div class="message-actions">
          ${replyBtn}
          ${recallBtn}
        </div>
      ` : '';
            // 🔥 新增：文件消息渲染
            let messageContent = '';
            if (msg.type === 'file') {
                const fileIcon = getFileIcon(msg.mimeType, msg.fileName || '');
                const fileSize = msg.fileSize ? formatFileSize(msg.fileSize) : '';
                const isImage = msg.mimeType && msg.mimeType.startsWith('image/');
                if (isImage) {
                    // 图片显示预览
                    const imageUrl = `${API_BASE}/api/download/${msg.fromSelf ? currentUser.id : peerId}/${msg.id}?requester=${currentUser.id}`;
                    messageContent = `
            <div class="file-message image-message">
              <div class="file-header">
                <span class="file-icon">${fileIcon}</span>
                <span class="file-name">${escapeHtml(msg.fileName)}</span>
                <span class="file-size">${fileSize}</span>
              </div>
              <div class="image-preview">
                <img src="${imageUrl}" alt="${escapeHtml(msg.fileName)}"
                     onclick="window.viewImage('${imageUrl}', '${escapeHtml(msg.fileName)}')">
              </div>
              <div class="file-actions">
                <button class="file-download-btn" onclick="window.downloadFile('${imageUrl}', '${escapeHtml(msg.fileName)}')">
                  保存图片
                </button>
              </div>
            </div>
          `;
                }
                else {
                    // 普通文件
                    const downloadUrl = `${API_BASE}/api/download/${msg.fromSelf ? currentUser.id : peerId}/${msg.id}?requester=${currentUser.id}`;
                    messageContent = `
            <div class="file-message">
              <div class="file-icon-large">${fileIcon}</div>
              <div class="file-info">
                <div class="file-name">${escapeHtml(msg.fileName)}</div>
                <div class="file-meta">${fileSize}</div>
                <button class="file-download-btn" onclick="window.downloadFile('${downloadUrl}', '${escapeHtml(msg.fileName)}')">
                  保存文件
                </button>
              </div>
            </div>
          `;
                }
            }
            else {
                // 文本消息
                messageContent = `
          <div class="${isRecalled ? 'message-recall' : ''}">
            ${isRecalled ? msg.content : escapeHtml(msg.content)}
          </div>
        `;
            }
            return `
        <div class="message-row ${msg.fromSelf ? 'me' : 'them'}">
          <div class="message-bubble" data-mid="${msg.id}">
            ${quoteContent}
            ${messageContent}
          </div>
          ${actions}
        </div>
      `;
        }).join('');
        el.messagesBox.scrollTop = el.messagesBox.scrollHeight;
    }
    // 🆕 全局操作函数
    window.replyMessage = function (messageId) {
        var _a;
        const list = messagesMap.get(selectedUserId);
        const msg = list === null || list === void 0 ? void 0 : list.find(m => m.id === messageId);
        if (!msg)
            return;
        quotingMessage = msg;
        el.quoteCard.classList.remove('hidden');
        el.quoteText.textContent = `${msg.fromSelf ? '我' : (_a = contacts.find(c => c.id === selectedUserId)) === null || _a === void 0 ? void 0 : _a.nickname}: ${msg.type === 'file' ? `[文件] ${msg.fileName}` : msg.content}`;
        el.msgTextarea.focus();
    };
    window.recallMessage = function (messageId) {
        if (!socket || !selectedUserId)
            return;
        const list = messagesMap.get(selectedUserId);
        const msg = list === null || list === void 0 ? void 0 : list.find(m => m.id === messageId);
        if (!msg || !msg.fromSelf || msg.timestamp < Date.now() - 180000) {
            alert('只能撤回3分钟内的消息');
            return;
        }
        socket.send(JSON.stringify({
            type: 'RECALL_MESSAGE',
            payload: { messageId, fromId: currentUser.id, toId: selectedUserId }
        }));
    };
    // 🔥 新增：全局文件操作函数
    window.downloadFile = function (url, fileName) {
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };
    window.viewImage = function (imageUrl, fileName) {
        const modal = document.createElement('div');
        modal.className = 'modal image-modal';
        modal.innerHTML = `
      <div class="modal-content" style="background: transparent; box-shadow: none;">
        <div class="modal-header" style="background: rgba(0,0,0,0.5);">
          <span style="color: white;">${fileName}</span>
          <button class="modal-close" style="color: white;">&times;</button>
        </div>
        <div class="modal-body" style="padding: 0; display: flex; justify-content: center; align-items: center;">
          <img src="${imageUrl}" style="max-width: 90vw; max-height: 80vh; border-radius: 8px;">
        </div>
      </div>
    `;
        modal.addEventListener('click', (e) => {
            if (e.target === modal || e.target.classList.contains('modal-close')) {
                document.body.removeChild(modal);
            }
        });
        document.body.appendChild(modal);
    };
    function cancelQuoting() {
        quotingMessage = null;
        el.quoteCard.classList.add('hidden');
    }
    // 📤 发送消息
    function sendMessage() {
        const content = el.msgTextarea.value.trim();
        if (!content || !selectedUserId || !socket)
            return;
        const tempId = 'tmp_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
        const payload = {
            fromId: currentUser.id,
            toId: selectedUserId,
            content,
            quoteId: quotingMessage === null || quotingMessage === void 0 ? void 0 : quotingMessage.id,
            tempId
        };
        socket.send(JSON.stringify({ type: 'SEND_MESSAGE', payload }));
        // 使用临时ID存储消息
        const tempMsg = Object.assign(Object.assign({}, payload), { id: tempId, timestamp: Date.now(), fromSelf: true, type: 'text' });
        if (!messagesMap.has(selectedUserId))
            messagesMap.set(selectedUserId, []);
        messagesMap.get(selectedUserId).push(tempMsg);
        // 保存到临时映射
        tempMessageMap.set(tempId, tempMsg);
        renderMessages();
        el.msgTextarea.value = '';
        cancelQuoting();
    }
    // 🛠️ 工具
    function getQuoteText(quoteId, list) {
        const quoteMsg = list.find(m => m.id === quoteId);
        if (!quoteMsg)
            return '[引用消息不存在]';
        let displayText = '';
        if (quoteMsg.type === 'file') {
            displayText = `[文件] ${quoteMsg.fileName || '未知文件'}`;
        }
        else if (quoteMsg.type === 'recalled') {
            displayText = '[已撤回]';
        }
        else {
            displayText = quoteMsg.content || '';
        }
        return `${quoteMsg.fromSelf ? '我' : '对方'}: ${displayText}`;
    }
    function selectConversation(targetId) {
        selectedUserId = targetId;
        const peer = contacts.find(c => c.id === targetId);
        if (!peer)
            return;
        // ✅ 检查currentPeerName元素是否存在
        if (el.currentPeerName) {
            el.currentPeerName.textContent = peer.nickname;
        }
        else {
            console.warn('currentPeerName元素未找到');
        }
        if (el.emptyChatView)
            el.emptyChatView.classList.add('hidden');
        if (el.chatPanel)
            el.chatPanel.classList.remove('hidden');
        renderMessages();
        clearUnreadBadge(targetId);
    }
    function setUnreadBadge(userId, show) {
        const badge = document.querySelector(`[data-unread="${userId}"]`);
        if (badge)
            badge.className = show ? 'unread-badge show' : 'unread-badge';
    }
    function clearUnreadBadge(userId) { setUnreadBadge(userId, false); }
    function addOrUpdateContact(user) {
        if (user.id === currentUser.id)
            return;
        if (!contacts.some(c => c.id === user.id)) {
            contacts.push(user);
            renderContactList();
        }
    }
    function removeContact(userId) {
        contacts = contacts.filter(c => c.id !== userId);
        renderContactList();
    }
    function updateProfileLocally(user) {
        if (user.id === currentUser.id)
            currentUser = user;
        const idx = contacts.findIndex(c => c.id === user.id);
        if (idx >= 0) {
            contacts[idx] = user;
            renderContactList();
        }
    }
    function showMainUI() {
        el.registerModal.classList.add('hidden');
        el.chatContainer.classList.remove('hidden');
    }
    function escapeHtml(s) {
        if (!s)
            return '';
        const map = { '<': '&lt;', '>': '&gt;' };
        return s.replace(/[<>]/g, m => map[m]);
    }
    // 注入设置按钮
    function injectSettingsButton() {
        const gear = document.createElement('div');
        gear.innerHTML = '⚙️';
        gear.className = 'settings-gear';
        gear.onclick = () => {
            el.settingsModal.classList.remove('hidden');
            el.nicknameSettingInput.value = (currentUser === null || currentUser === void 0 ? void 0 : currentUser.nickname) || '';
        };
        document.body.appendChild(gear);
    }
    window.addEventListener('DOMContentLoaded', () => {
        injectSettingsButton();
        init();
    });
})();
