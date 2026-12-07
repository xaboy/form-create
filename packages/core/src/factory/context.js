import unique from '@form-create/utils/lib/unique';
import toCase from '@form-create/utils/lib/tocase';
import extend from '@form-create/utils/lib/extend';
import {enumerable, invoke, mergeRule} from '../frame/util';
import {deepCopy} from '@form-create/utils/lib/deepextend';
import {markRaw, reactive} from 'vue';
import is from '@form-create/utils/lib/type';
import toArray from '@form-create/utils/lib/toarray';

function bind(ctx) {
    Object.defineProperties(ctx.origin, {
        __fc__: enumerable(markRaw(ctx), true)
    });
    if(ctx.rule !== ctx.origin) {
        Object.defineProperties(ctx.rule, {
            __fc__: enumerable(markRaw(ctx), true)
        });
    }
}

export default function RuleContext(handle, rule, defaultValue) {
    const id = unique();
    const isInput = !!rule.field;
    extend(this, {
        id,
        ref: id,
        wrapRef: id + 'fi',
        rule,
        origin: rule.__origin__ || rule,
        name: rule.name,
        pending: {},
        none: false,
        watch: [],
        linkOn: [],
        root: [],
        ctrlRule: [],
        children: [],
        parent: null,
        group: rule.subRule ? this : null,
        cacheConfig: null,
        prop: {...rule},
        computed: {},
        payload: {},
        refRule: {},
        handlers: null,
        input: isInput,
        el: undefined,
        exportEl: undefined,
        defaultValue: isInput ? deepCopy(defaultValue) : undefined,
        field: rule.field || undefined
    })

    this.updateKey();
    bind(this);
    this.update(handle, true);
}

extend(RuleContext.prototype, {
    getParentGroup() {
        let ctx = this.parent;
        while (ctx) {
            if (ctx.group) {
                return ctx;
            }
            ctx = ctx.parent;
        }
    },
    loadChildrenPending() {
        const children = this.rule.children || [];
        if (Array.isArray(children))
            return children;
        return this.loadPending({
            key: 'children', origin: children, def: [],
            onLoad: (data) => {
                this.$handle && this.$handle.loadChildren(data, this);
            }, onUpdate: (value, oldValue) => {
                if (this.$handle) {
                    value === oldValue ? this.$handle.loadChildren(value, this) : this.$handle.updateChildren(this, value, oldValue);
                }
            }, onReload: (value) => {
                if (this.$handle) {
                    this.$handle.updateChildren(this, [], value);
                } else {
                    delete this.pending.children;
                }
            }
        });
    },
    loadPending(config) {
        const {key, origin, def, onLoad, onReload, onUpdate} = config;

        if (this.pending[key] && this.pending[key].origin === origin) {
            return this.getPending(key, def);
        }

        delete this.pending[key];

        let value = origin;
        if (is.Function(origin)) {
            let source = invoke(() => origin({
                rule: this.rule, api: this.$api, update: (data) => {
                    const value = data || def;
                    const oldValue = this.getPending(key, def);
                    this.setPending(key, origin, value);
                    onUpdate && onUpdate(value, oldValue);
                }, reload: () => {
                    const oldValue = this.getPending(key, def);
                    delete this.pending[key];
                    onReload && onReload(oldValue);
                    this.$api && this.$api.sync(this.rule);
                }
            }));
            if (source && is.Function(source.then)) {
                source.then((data) => {
                    const value = data || def;
                    this.setPending(key, origin, value);
                    onLoad && onLoad(value);
                    this.$api && this.$api.sync(this.rule);
                }).catch(e => {
                    console.error(e);
                })
                value = def;
                this.setPending(key, origin, value);
            } else {
                value = source || def;
                this.setPending(key, origin, value);
                onLoad && onLoad(value);
            }
        }
        return value;
    },
    getPending(key, def) {
        return (this.pending[key] && this.pending[key].value) || def;
    },
    setPending(key, origin, value) {
        this.pending[key] = {
            origin,
            value: reactive(value)
        };
    },
    effectData(name) {
        if (!this.payload[name]) {
            this.payload[name] = {};
        }
        return this.payload[name];
    },
    clearEffectData(name) {
        if (name === undefined) {
            this.payload = {};
        } else {
            delete this.payload[name];
        }
    },
    updateKey(flag) {
        this.key = unique();
        flag && this.parent && this.parent.updateKey(flag);
    },
    updateType() {
        this.originType = this.rule.type;
        this.type = toCase(this.rule.type);
        this.trueType = this.$handle.getType(this.originType);
    },
    setParser(parser) {
        this.parser = parser;
        parser.init(this);
    },
    initProp() {
        const rule = {...this.rule};
        delete rule.children;
        delete rule.validate;
        this.prop = mergeRule({}, [rule, ...Object.keys(this.payload).map(k => this.payload[k]), this.computed]);
        if (rule.col && rule.col?.show !== false) {
            this.prop.col.show = true;
        }
        this.prop.validate = [...this.refRule?.__$validate?.value || [], ...this.prop.validate || []]
    },
    initNone() {
        this.none = !(is.Undef(this.prop.display) || !!this.prop.display)
    },
    hasHidden() {
        return (!!this.rule.hidden) || (this.parent ? this.parent.hasHidden() : false);
    },
    injectValidate() {
        return this.prop.validate;
    },
    check(handle) {
        return this.vm === handle.vm
    },
    unwatch() {
        this.watch.forEach(un => un());
        this.watch = [];
        Object.keys(this.refRule).forEach(key => {
            if (key.indexOf('__$') === 0) {
                const ref = this.refRule[key];
                // computed 的求值函数闭包握着 handler，规则本身又被外部长期持有。
                // 只摘引用不断开 effect，销毁后的表单仍会被规则上的依赖挂住。
                if (ref && ref.effect && typeof ref.effect.stop === 'function') {
                    ref.effect.stop();
                }
            }
            delete this.refRule[key];
        });
    },
    unlink() {
        this.linkOn.forEach(un => un());
        this.linkOn = [];
    },
    link() {
        this.unlink();
        this.$handle.appendLink(this);
    },
    watchTo() {
        this.$handle.watchCtx(this);
    },
    delete() {
        this.unwatch();
        this.unlink();
        this.rmCtrl();
        if (this.parent) {
            this.parent.children.splice(this.parent.children.indexOf(this) >>> 0, 1);
        }
        extend(this, {
            deleted: true,
            computed: {},
            parent: null,
            children: [],
            cacheConfig: null,
            none: false,
            handlers: null,
            // __fc__ 不可配置，不能删。ctx 会随规则留下来，复用时靠 update() 重新绑上。
            // 因此必须把指向表单实例的引用摘掉，否则已卸载的组件树会一直挂在规则上。
            $handle: null,
            $render: null,
            $api: null,
            vm: null,
            vNode: null,
            el: undefined,
            exportEl: undefined,
        })
    },
    rmCtrl() {
        this.ctrlRule.forEach(ctrl => ctrl.__fc__ && ctrl.__fc__.rm());
        this.ctrlRule = [];
    },
    rm() {
        const _rm = () => {
            let index = this.root.indexOf(this.origin);
            if (index > -1) {
                this.root.splice(index, 1);
                this.$handle && this.$handle.refresh();
            }
        }
        if (this.deleted) {
            _rm();
            return;
        }
        this.$handle.noWatch(() => {
            this.$handle.deferSyncValue(() => {
                this.rmCtrl();
                _rm();
                this.$handle.rmCtx(this);
                extend(this, {
                    root: []
                });
            }, this.input);
        });
    },
    update(handle, init) {
        extend(this, {
            deleted: false,
            $handle: handle,
            $render: handle.$render,
            $api: handle.api,
            vm: handle.vm,
            vNode: handle.$render.vNode,
            updated: false,
            cacheValue: this.rule.value
        });
        if (!init) {
            // delete 时为了放开校验闭包把 prop 清空了，复用这条规则要按初次创建的方式补回来
            this.prop = {...this.rule};
            this.unwatch();
        }
        this.watchTo();
        this.link();
        this.updateType();
    }
})
