import FormCreateFactory from './frame/index';
import fragment from './components/fragment';
import Creator, {creatorFactory} from './factory/creator';
import Manager from './factory/manager';
import {copyRule, copyRules, mergeRule, parseJson, toJson, setSafeMode, dayjs} from './frame/util';

export {
    creatorFactory, Creator, Manager,
    parseJson, toJson, setSafeMode, copyRule, copyRules, mergeRule, fragment, dayjs
};

export default FormCreateFactory;
