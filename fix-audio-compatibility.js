/**
 * 音频兼容性修复脚本
 * 解决音频解码错误问题
 */

// 音频兼容性修复
window.fixAudioCompatibility = function() {
    console.log('🔧 开始修复音频兼容性问题...');
    
    // 检测浏览器音频支持
    const audio = document.createElement('audio');
    const canPlayWAV = audio.canPlayType('audio/wav');
    const canPlayOGG = audio.canPlayType('audio/ogg');
    const canPlayMP3 = audio.canPlayType('audio/mpeg');
    
    console.log('音频格式支持检测:');
    console.log('WAV:', canPlayWAV);
    console.log('OGG:', canPlayOGG);
    console.log('MP3:', canPlayMP3);
    
    // 根据项目规范，强制使用WAV格式
    // 参考规范：音频格式使用WAV，预加载msg_other.wav和msg_me.wav
    const musicList = {
        msg_other: 'audio/msg_other.wav',
        msg_me: 'audio/msg_me.wav'
    };
    
    console.log('✅ 使用WAV格式音频（根据项目规范）');
    
    // 更新消息管理器的音频列表
    if (window.messageManager) {
        window.messageManager.musicList = musicList;
        console.log('✅ 音频列表已更新:', musicList);
    }
    
    // 创建音频预加载
    function preloadAudio(src) {
        return new Promise((resolve, reject) => {
            const audio = new Audio();
            audio.addEventListener('canplaythrough', () => {
                console.log(`✅ 音频预加载成功: ${src}`);
                resolve(audio);
            });
            audio.addEventListener('error', (e) => {
                console.warn(`⚠️ 音频预加载失败: ${src}`, e);
                reject(e);
            });
            audio.src = src;
            audio.load();
        });
    }
    
    // 预加载音频文件
    const preloadPromises = Object.values(musicList).map(preloadAudio);
    
    Promise.allSettled(preloadPromises).then(results => {
        const successCount = results.filter(r => r.status === 'fulfilled').length;
        console.log(`🎵 音频预加载完成: ${successCount}/${results.length} 成功`);
    });
    
    return true;
};

// 增强的安全音频播放函数
window.playAudioSafely = async function(audioElement) {
    if (!audioElement) {
        console.warn('音频元素不存在');
        return false;
    }
    
    try {
        // 确保音频已加载
        if (audioElement.readyState < 2) {
            await new Promise((resolve, reject) => {
                const timeout = setTimeout(() => reject(new Error('音频加载超时')), 5000);
                audioElement.addEventListener('canplay', () => {
                    clearTimeout(timeout);
                    resolve();
                }, { once: true });
                audioElement.load();
            });
        }
        
        // 重置音频到开始位置
        audioElement.currentTime = 0;
        
        // 播放音频
        const playPromise = audioElement.play();
        
        if (playPromise !== undefined) {
            await playPromise;
            console.log('✅ 音频播放成功');
            return true;
        }
        
        return false;
    } catch (error) {
        console.warn('⚠️ 音频播放失败:', error.message);
        
        // 尝试常见的错误解决方案
        if (error.name === 'NotAllowedError') {
            console.log('🔊 需要用户交互才能播放音频');
            // 创建用户交互提示
            if (!window.audioInteractionPrompted) {
                window.audioInteractionPrompted = true;
                if (window.showToast) {
                    window.showToast('请点击页面任意位置以启用消息提示音', 'info');
                }
            }
        } else if (error.name === 'NotSupportedError') {
            console.warn('❌ 音频格式不支持');
        } else if (error.name === 'AbortError') {
            console.warn('⏹️ 音频播放被中断');
        }
        
        return false;
    }
};

// 页面加载完成后自动修复
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', fixAudioCompatibility);
} else {
    fixAudioCompatibility();
}

// 导出修复函数供其他模块使用
window.audioCompatibilityFixed = true;