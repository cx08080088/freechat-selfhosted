/**
 * 用户模型类
 * 管理用户数据和相关操作
 * 
 * @class User
 * @description 用户实体模型，包含用户信息和操作方法
 * @example
 * const user = new User('张三', 'img/avatar.jpg');
 * user.save(); // 保存到localStorage
 */

class User {
    /**
     * 创建用户实例
     * @param {string} name - 用户名
     * @param {string} img - 用户头像路径
     * @param {number} [fcid] - 用户FCID（可选）
     * @param {string} [role] - 用户角色（可选，默认为user或admin）
     */
    constructor(name, img, fcid, role) {
        this.name = name || '匿名用户';
        this.img = img || 'img/none.jpg';
        
        // 添加FCID属性，如果未提供则生成10位随机数
        if (fcid !== undefined) {
            this.fcid = fcid;
        } else {
            this.fcid = this.generateFCID();
        }
        
        // 添加角色属性，根据是否为管理员页面设置默认角色
        if (role !== undefined) {
            this.role = role;
        } else {
            this.role = this.getDefaultRole();
        }
    }

    /**
     * 生成10位随机FCID
     * @returns {number} 10位随机数
     */
    generateFCID() {
        return Math.floor(Math.random() * 9000000000) + 1000000000;
    }

    /**
     * 获取默认角色
     * @returns {string} 角色类型（admin/user）
     */
    getDefaultRole() {
        return (typeof window !== 'undefined' && window.IS_ADMIN_PAGE === true) 
            ? "admin" 
            : "user";
    }

    /**
     * 验证用户名
     * @param {string} name - 用户名
     * @returns {{valid: boolean, message: string}} 验证结果
     */
    static validateName(name) {
        if (!name || name.trim() === '') {
            return { valid: false, message: '请输入昵称' };
        }
        
        if (name.length >= 10) {
            return { valid: false, message: '昵称长度不能超过9个字符' };
        }
        
        // 检查是否包含非法字符
        const illegalChars = /[<>"'&]/;
        if (illegalChars.test(name)) {
            return { valid: false, message: '昵称包含非法字符' };
        }
        
        return { valid: true, message: '' };
    }

    /**
     * 保存用户到本地存储
     */
    save() {
        if (typeof storageUtil !== 'undefined') {
            storageUtil.setObj('user', this);
        }
    }

    /**
     * 从本地存储加载用户
     * @returns {User|null} 用户实例或null
     */
    static load() {
        if (typeof storageUtil !== 'undefined') {
            const userData = storageUtil.getObj('user');
            if (userData) {
                return new User(
                    userData.name, 
                    userData.img, 
                    userData.fcid, 
                    userData.role
                );
            }
        }
        return null;
    }

    /**
     * 从本地存储删除用户
     * @returns {boolean} 是否删除成功
     */
    static remove() {
        if (typeof storageUtil !== 'undefined') {
            return storageUtil.remove('user');
        }
        return false;
    }

    /**
     * 获取用户信息对象
     * @returns {{name: string, img: string, fcid: number, role: string}} 用户信息
     */
    toJSON() {
        return {
            name: this.name,
            img: this.img,
            fcid: this.fcid,
            role: this.role
        };
    }

    /**
     * 判断是否为管理员
     * @returns {boolean} 是否为管理员
     */
    isAdmin() {
        return this.role === 'admin';
    }

    /**
     * 获取用户显示名称
     * @returns {string} 显示名称
     */
    getDisplayName() {
        return this.isAdmin() ? `${this.name} (管理员)` : this.name;
    }
}

// 导出到全局
if (typeof window !== 'undefined') {
    window.user = User;
}
