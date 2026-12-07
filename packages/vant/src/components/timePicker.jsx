import {computed, defineComponent, ref, toRef} from 'vue';

const NAME = 'fcTimePicker';

const FULL_COLUMNS = ['hour', 'minute', 'second'];

const toColumns = (value) => {
    if (value == null || value === '') {
        return [];
    }
    return String(value).split(':');
};

const toClock = (columnsType, values) => {
    const slots = ['00', '00', '00'];
    columnsType.forEach((col, index) => {
        const pos = FULL_COLUMNS.indexOf(col);
        const raw = values && values[index];
        if (pos > -1 && raw != null && raw !== '') {
            slots[pos] = String(raw).padStart(2, '0');
        }
    });
    return slots.join(':');
};

const clockValue = (clock) => {
    const [hour = 0, minute = 0, second = 0] = String(clock).split(':').map(item => parseInt(item, 10) || 0);
    return hour * 3600 + minute * 60 + second;
};

export default defineComponent({
    name: NAME,
    inheritAttrs: false,
    props: {
        disabled: Boolean,
        clearable: Boolean,
        placeholder: String,
        modelValue: [String, Number, Array],
        isRange: Boolean,
    },
    emits: ['update:modelValue', 'fc.el', 'change'],
    setup(props, {attrs, emit}) {
        const show = ref(false);
        const modelValue = toRef(props, 'modelValue');
        const startColumns = ref([]);
        const endColumns = ref([]);
        const columnsType = computed(() => attrs.columnsType || ['hour', 'minute']);

        const formValue = computed(() => toColumns(modelValue.value));

        const endMinTime = computed(() => {
            const startClock = toClock(columnsType.value, startColumns.value);
            if (!attrs.minTime) {
                return startClock;
            }
            const userMinClock = toClock(FULL_COLUMNS, toColumns(attrs.minTime));
            return clockValue(userMinClock) > clockValue(startClock) ? userMinClock : startClock;
        });

        const displayValue = computed(() => {
            if (!props.isRange) {
                return modelValue.value == null ? '' : modelValue.value;
            }
            const value = Array.isArray(modelValue.value) ? modelValue.value : [];
            return value.filter(item => item != null && item !== '').join(' - ');
        });

        const onInput = (val) => {
            emit('update:modelValue', val);
            emit('change', val);
        }

        const isEndBeforeStart = (end, start) => {
            return clockValue(toClock(columnsType.value, end)) < clockValue(toClock(columnsType.value, start));
        };

        const syncRange = () => {
            const value = Array.isArray(modelValue.value) ? modelValue.value : [];
            const start = toColumns(value[0]);
            const end = toColumns(value[1]);
            startColumns.value = start;
            endColumns.value = isEndBeforeStart(end, start) ? start.slice() : end;
        };

        return {
            show,
            formValue,
            startColumns,
            endColumns,
            endMinTime,
            displayValue,
            open() {
                if (props.disabled) {
                    return;
                }
                if (props.isRange) {
                    syncRange();
                }
                show.value = true;
            },
            onStartChange(val) {
                const start = Array.isArray(val) ? val.slice() : [];
                startColumns.value = start;
                if (isEndBeforeStart(endColumns.value, start)) {
                    endColumns.value = start.slice();
                }
            },
            onEndChange(val) {
                endColumns.value = Array.isArray(val) ? val.slice() : [];
            },
            confirm({selectedValues}) {
                onInput((selectedValues || []).join(':'));
                show.value = false;
            },
            confirmRange(values) {
                const range = (Array.isArray(values) ? values : []).slice(0, 2).map((item) => {
                    const selected = item && item.selectedValues;
                    return Array.isArray(selected) ? selected.join(':') : '';
                });
                onInput([range[0] || '', range[1] || '']);
                show.value = false;
            },
            clear(e) {
                e.stopPropagation();
                onInput(props.isRange ? [] : '');
            }
        }
    },
    render() {
        const clearIcon = () => {
            return this.$props.clearable && !this.$props.disabled && this.displayValue ?
                <i class="van-badge__wrapper van-icon van-icon-clear van-field__clear"
                    onClick={this.clear}></i> : undefined;
        }
        const {title, confirmButtonText, cancelButtonText, ...pickerAttrs} = this.$attrs;
        const picker = this.isRange ? <van-picker-group
            title={title}
            confirmButtonText={confirmButtonText}
            cancelButtonText={cancelButtonText}
            tabs={['开始时间', '结束时间']}
            nextStepText="下一步"
            onConfirm={this.confirmRange}
            onCancel={() => this.show = false}
        >
            <van-time-picker
                columnsType={['hour', 'minute']}
                {...pickerAttrs}
                modelValue={this.startColumns}
                onUpdate:modelValue={this.onStartChange}
            />
            <van-time-picker
                columnsType={['hour', 'minute']}
                {...pickerAttrs}
                minTime={this.endMinTime}
                modelValue={this.endColumns}
                onUpdate:modelValue={this.onEndChange}
            />
        </van-picker-group> : <van-time-picker
            columnsType={['hour', 'minute']}
            {...this.$attrs}
            modelValue={this.formValue}
            onConfirm={this.confirm}
            onCancel={() => this.show = false}
        />;
        return <div class="_fc-time-picker">
            <van-field ref="el" placeholder={this.placeholder} readonly disabled={this.$props.disabled}
                onClick={this.open}
                model-value={this.displayValue} border={false} isLink v-slots={{
                    'right-icon': clearIcon
                }}/>
            <van-popup show={this.show} onUpdate:show={(v) => this.show = v} round position="bottom">
                {this.show ? picker : null}
            </van-popup>
        </div>
    },
    mounted() {
        this.$emit('fc.el', this.$refs.el);
    }
});
