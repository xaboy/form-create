import {computed, defineComponent, ref, toRef, watch} from 'vue';
import {normalizeOptions} from '../core/utils';

const NAME = 'fcCascader';

export default defineComponent({
    name: NAME,
    inheritAttrs: false,
    props: {
        placeholder: String,
        disabled: Boolean,
        clearable: Boolean,
        multiple: Boolean,
        checkStrictly: Boolean,
        fieldNames: Object,
        modelValue: [String, Number, Array],
        options: Array,
    },
    emits: ['update:modelValue', 'fc.el', 'change'],
    setup(props, _) {
        const show = ref(false);
        const modelValue = toRef(props, 'modelValue');
        const fieldNames = toRef(props, 'fieldNames', {});
        const options = computed(() => {
            if (fieldNames?.value?.text) {
                return props.options || [];
            } else {
                return normalizeOptions(props.options || []);
            }
        })

        const textKey = () => fieldNames.value?.text || 'text';
        const valueKey = () => fieldNames.value?.value || 'value';
        const childrenKey = () => fieldNames.value?.children || 'children';

        const toArray = (val) => {
            if (Array.isArray(val)) {
                return val;
            }
            if (val == null || val === '') {
                return [];
            }
            return [val];
        }

        const selectedValues = computed(() => toArray(modelValue.value));

        const findOptions = (options, value, path) => {
            for (let i = 0; i < options.length; i++) {
                if (options[i][valueKey()] === value) {
                    return [...path, options[i]];
                } else if (options[i][childrenKey()]) {
                    const find = findOptions(options[i][childrenKey()], value, [...path, options[i]]);
                    if (find) {
                        return find;
                    }
                }
            }
        }

        const getLabel = (value) => {
            const path = findOptions(options.value, value, []);
            return path ? path.map((option) => option[textKey()]).join(' / ') : value;
        }

        const updateInputValue = (n) => {
            if (props.multiple) {
                return toArray(n).map(getLabel).join('，');
            }
            if (n == null || n === '') {
                return '';
            }
            return getLabel(n);
        }

        const inputValue = ref(updateInputValue(modelValue.value));

        watch(() => modelValue.value, (n) => {
            inputValue.value = updateInputValue(n);
        });

        watch(() => options.value, () => {
            if (modelValue.value != null && modelValue.value !== '') {
                inputValue.value = updateInputValue(modelValue.value);
            }
        }, {deep: true});

        const onInput = (val) => {
            _.emit('update:modelValue', val);
            _.emit('change', val);
        }

        const toggleValue = (value) => {
            const values = selectedValues.value.slice();
            const index = values.indexOf(value);
            if (index > -1) {
                values.splice(index, 1);
            } else {
                values.push(value);
            }
            onInput(values);
        }

        const selectNode = (option, e) => {
            e.stopPropagation();
            if (option.disabled) {
                return;
            }
            const value = option[valueKey()];
            if (props.multiple) {
                toggleValue(value);
                return;
            }
            inputValue.value = getLabel(value);
            show.value = false;
            onInput(value);
        }

        return {
            show,
            inputValue,
            options,
            selectedValues,
            getLabel,
            open() {
                if (props.disabled) {
                    return;
                }
                show.value = true;
            },
            confirm({selectedOptions, value}) {
                inputValue.value = selectedOptions.map((option) => option[textKey()]).join(' / ');
                show.value = false;
                onInput(value);
            },
            onMultipleChange({value, selectedOptions}) {
                const option = selectedOptions[selectedOptions.length - 1];
                if (option && option[childrenKey()]) {
                    return;
                }
                toggleValue(value);
            },
            removeValue(value, e) {
                e.stopPropagation();
                onInput(selectedValues.value.filter((item) => item !== value));
            },
            renderOption({option}) {
                const hasChildren = !!option[childrenKey()];
                if (hasChildren && !props.checkStrictly) {
                    return <span class="_fc-cascader-option-text">{option[textKey()]}</span>;
                }
                const value = option[valueKey()];
                const checked = props.multiple ? selectedValues.value.includes(value) : modelValue.value === value;
                return <span class="_fc-cascader-option">
                    <span class="_fc-cascader-option-text">{option[textKey()]}</span>
                    <i class={['van-badge__wrapper van-icon _fc-cascader-check', checked ? 'van-icon-success is-checked' : 'van-icon-circle']}
                        onClick={hasChildren ? (e) => selectNode(option, e) : undefined}></i>
                </span>;
            },
            clear(e) {
                e.stopPropagation();
                inputValue.value = '';
                onInput(props.multiple ? [] : '');
            }
        }
    },
    render() {
        const clearIcon = () => {
            return this.$props.clearable && !this.$props.disabled && this.inputValue ?
                <i class="van-badge__wrapper van-icon van-icon-clear van-field__clear"
                    onClick={this.clear}></i> : undefined;
        }

        const multiple = this.$props.multiple;
        const checkable = multiple || this.$props.checkStrictly;
        const cascaderProps = {
            ...this.$attrs,
            fieldNames: this.fieldNames,
            options: this.options,
            onClose: () => this.show = false,
        };
        if (multiple) {
            if (cascaderProps.title == null) {
                cascaderProps.title = `已选择 ${this.selectedValues.length} 项`;
            }
            cascaderProps.onChange = this.onMultipleChange;
        } else {
            cascaderProps.modelValue = this.modelValue;
            cascaderProps.onFinish = this.confirm;
        }

        return <div class={checkable ? '_fc-cascader _fc-cascader-checkable' : '_fc-cascader'}>
            <van-field ref="el" placeholder={this.placeholder} readonly disabled={this.$props.disabled}
                onClick={this.open}
                model-value={this.inputValue} border={false} isLink v-slots={{
                    'right-icon': clearIcon
                }}/>
            <van-popup show={this.show} onUpdate:show={(v) => this.show = v} round position="bottom">
                <van-cascader {...cascaderProps} v-slots={checkable ? {option: this.renderOption} : undefined}/>
                {multiple && this.selectedValues.length ? <div class="_fc-cascader-tags">
                    {this.selectedValues.map((value) => <span class="_fc-cascader-tag" key={value}>
                        <span class="_fc-cascader-tag-text">{this.getLabel(value)}</span>
                        <i class="van-badge__wrapper van-icon van-icon-cross" onClick={(e) => this.removeValue(value, e)}></i>
                    </span>)}
                </div> : null}
                {multiple ? <div class="_fc-cascader-footer">
                    <van-button type="primary" block onClick={() => this.show = false}>确定</van-button>
                </div> : null}
            </van-popup>
        </div>
    },
    mounted() {
        this.$emit('fc.el', this.$refs.el);
    }
});
